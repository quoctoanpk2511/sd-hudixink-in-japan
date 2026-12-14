"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getT } from "@/i18n/server";
import { runAction, zodFail, type ActionResult } from "@/lib/action-result";
import { id as idSchema } from "@/lib/schemas/common";
import { vendorSchema } from "@/lib/schemas/vendor";
import { createClient } from "@/lib/supabase/server";
import { UserError } from "@/lib/user-error";
import { deleteRecordSchema } from "../products/_lib/delete";
import { formToObject } from "../products/_lib/form-data";
import { guard } from "../products/_lib/guard";

/** Tạo hoặc sửa người bán. Có `id` -> sửa; tạo mới xong về danh sách. Quyền: vendor.write. */
export async function saveVendorAction(fd: FormData): Promise<ActionResult<{ id: string }>> {
  const auth = await guard("vendor.write");
  if (!auth.ok) return auth;
  const raw = formToObject(fd, { bools: ["taxFree", "isActive"] });
  const idParsed = idSchema("người bán").optional().safeParse(raw.id ? raw.id : undefined);
  if (!idParsed.success) return zodFail(idParsed.error);
  const parsed = vendorSchema.safeParse(raw);
  if (!parsed.success) return zodFail(parsed.error);
  const v = parsed.data;
  const vendorId = idParsed.data;
  const t = await getT();

  const res = await runAction(async () => {
    const supabase = await createClient();
    const row = {
      name: v.name,
      type: v.type,
      url: v.url,
      address: v.address,
      tax_free: v.taxFree,
      note: v.note,
      is_active: v.isActive,
    };
    if (vendorId) {
      const { data, error } = await supabase.from("vendors").update(row).eq("id", vendorId).select("id");
      if (error) throw error;
      if (!data?.length) throw new UserError(t("masterData.vendor.error.notFound"));
      return { id: vendorId };
    }
    // `code` (V-001…) do DB tự sinh.
    const { data, error } = await supabase.from("vendors").insert({ ...row, code: "" }).select("id").single();
    if (error) throw error;
    return { id: data.id };
  }, vendorId ? t("masterData.vendor.action.saved") : t("masterData.vendor.action.created"));

  if (res.ok) {
    revalidatePath("/vendors");
    revalidatePath(`/vendors/${res.data.id}`);
    if (!vendorId) redirect("/vendors");
  }
  return res;
}

/** Xoá hẳn người bán chưa có chứng từ nào dùng (RPC delete_vendor), xong về danh sách. Quyền: vendor.delete. */
export async function deleteVendorAction(fd: FormData): Promise<ActionResult> {
  const auth = await guard("vendor.delete");
  if (!auth.ok) return auth;
  const parsed = deleteRecordSchema("người bán").safeParse(formToObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const res = await runAction(async () => {
    const supabase = await createClient();
    const { error } = await supabase.rpc("delete_vendor", { p_id: parsed.data.id });
    if (error) throw error;
  });
  if (res.ok) {
    revalidatePath("/vendors");
    redirect("/vendors");
  }
  return res;
}
