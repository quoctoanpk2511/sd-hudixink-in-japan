"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getT } from "@/i18n/server";
import { runAction, zodFail, type ActionResult } from "@/lib/action-result";
import { id as idSchema } from "@/lib/schemas/common";
import { addressSchema, customerSchema } from "@/lib/schemas/customer";
import { createClient } from "@/lib/supabase/server";
import { UserError } from "@/lib/user-error";
import { deleteRecordSchema } from "../products/_lib/delete";
import { formToObject } from "../products/_lib/form-data";
import { guard } from "../products/_lib/guard";

/** Tạo hoặc sửa khách hàng. Có `id` -> sửa. Tạo mới xong chuyển tới trang chi tiết. Quyền: customer.write. */
export async function saveCustomerAction(fd: FormData): Promise<ActionResult<{ id: string }>> {
  const auth = await guard("customer.write");
  if (!auth.ok) return auth;
  const raw = formToObject(fd, { bools: ["isActive"] });
  const idParsed = idSchema("khách hàng").optional().safeParse(raw.id ? raw.id : undefined);
  if (!idParsed.success) return zodFail(idParsed.error);
  const parsed = customerSchema.safeParse(raw);
  if (!parsed.success) return zodFail(parsed.error);
  const c = parsed.data;
  const customerId = idParsed.data;
  const t = await getT();

  const res = await runAction(async () => {
    const supabase = await createClient();
    const row = {
      name: c.name,
      phone: c.phone,
      zalo: c.zalo,
      facebook: c.facebook,
      group_code: c.groupCode,
      markup_pct: c.markupPct,
      note: c.note,
      is_active: c.isActive,
    };
    if (customerId) {
      const { data, error } = await supabase.from("customers").update(row).eq("id", customerId).select("id");
      if (error) throw error;
      if (!data?.length) throw new UserError(t("masterData.customer.error.notFound"));
      return { id: customerId };
    }
    // `code` (C-0001…) do DB tự sinh, giá trị gửi lên bị trigger ghi đè.
    const { data, error } = await supabase.from("customers").insert({ ...row, code: "" }).select("id").single();
    if (error) throw error;
    return { id: data.id };
  }, customerId ? t("masterData.customer.action.saved") : t("masterData.customer.action.created"));

  if (res.ok) {
    revalidatePath("/customers");
    revalidatePath(`/customers/${res.data.id}`);
    if (!customerId) redirect(`/customers/${res.data.id}`);
  }
  return res;
}

/** Thêm / sửa địa chỉ; chỉ một địa chỉ mặc định mỗi khách (địa chỉ đầu tiên tự là mặc định). Quyền: customer.write. */
export async function saveAddressAction(fd: FormData): Promise<ActionResult<{ id: string }>> {
  const auth = await guard("customer.write");
  if (!auth.ok) return auth;
  const raw = formToObject(fd, { bools: ["isDefault"] });
  const idParsed = idSchema("địa chỉ").optional().safeParse(raw.id ? raw.id : undefined);
  if (!idParsed.success) return zodFail(idParsed.error);
  const parsed = addressSchema.safeParse(raw);
  if (!parsed.success) return zodFail(parsed.error);
  const a = parsed.data;
  const addressId = idParsed.data;
  const t = await getT();

  const res = await runAction(async () => {
    const supabase = await createClient();
    const existing = await supabase
      .from("customer_addresses")
      .select("id", { count: "exact", head: true })
      .eq("customer_id", a.customerId);
    if (existing.error) throw existing.error;
    const makeDefault = a.isDefault || (existing.count ?? 0) === 0;

    // Bỏ mặc định cũ trước để không vướng unique index "một mặc định / khách".
    if (makeDefault) {
      let unset = supabase
        .from("customer_addresses")
        .update({ is_default: false })
        .eq("customer_id", a.customerId)
        .eq("is_default", true);
      if (addressId) unset = unset.neq("id", addressId);
      const { error } = await unset;
      if (error) throw error;
    }

    const row = {
      label: a.label,
      recipient: a.recipient,
      phone: a.phone,
      address: a.addressLine,
      is_default: makeDefault,
    };
    if (addressId) {
      const { data, error } = await supabase
        .from("customer_addresses")
        .update(row)
        .eq("id", addressId)
        .eq("customer_id", a.customerId)
        .select("id");
      if (error) throw error;
      if (!data?.length) throw new UserError(t("masterData.customer.error.addressNotFound"));
      return { id: addressId };
    }
    const { data, error } = await supabase
      .from("customer_addresses")
      .insert({ ...row, customer_id: a.customerId })
      .select("id")
      .single();
    if (error) throw error;
    return { id: data.id };
  }, addressId ? t("masterData.customer.action.addressSaved") : t("masterData.customer.action.addressAdded"));

  if (res.ok) revalidatePath(`/customers/${a.customerId}`);
  return res;
}

const deleteAddressInput = z.object({ addressId: idSchema("địa chỉ"), customerId: idSchema("khách hàng") });

/** Xoá địa chỉ (được phép xoá cứng). Quyền: customer.write. */
export async function deleteAddressAction(fd: FormData): Promise<ActionResult> {
  const auth = await guard("customer.write");
  if (!auth.ok) return auth;
  const parsed = deleteAddressInput.safeParse(formToObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const t = await getT();
  const res = await runAction(async () => {
    const supabase = await createClient();
    const { error } = await supabase
      .from("customer_addresses")
      .delete()
      .eq("id", parsed.data.addressId)
      .eq("customer_id", parsed.data.customerId);
    if (error) {
      if (error.code === "23503") {
        throw new UserError(t("masterData.customer.error.addressInUse"));
      }
      throw error;
    }
  }, t("masterData.customer.action.addressDeleted"));
  if (res.ok) revalidatePath(`/customers/${parsed.data.customerId}`);
  return res;
}

/** Xoá hẳn khách hàng chưa có chứng từ nào dùng (RPC delete_customer), xong về danh sách. Quyền: customer.delete. */
export async function deleteCustomerAction(fd: FormData): Promise<ActionResult> {
  const auth = await guard("customer.delete");
  if (!auth.ok) return auth;
  const parsed = deleteRecordSchema("khách hàng").safeParse(formToObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const res = await runAction(async () => {
    const supabase = await createClient();
    const { error } = await supabase.rpc("delete_customer", { p_id: parsed.data.id });
    if (error) throw error;
  });
  if (res.ok) {
    revalidatePath("/customers");
    redirect("/customers");
  }
  return res;
}
