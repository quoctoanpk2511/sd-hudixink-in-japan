"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getT } from "@/i18n/server";
import { runAction, zodFail, type ActionResult } from "@/lib/action-result";
import { id as idSchema } from "@/lib/schemas/common";
import { carrierSchema } from "@/lib/schemas/carrier";
import { createClient } from "@/lib/supabase/server";
import { UserError } from "@/lib/user-error";
import { deleteRecordSchema } from "../products/_lib/delete";
import { formToObject } from "../products/_lib/form-data";
import { guard } from "../products/_lib/guard";

/** Tạo hoặc sửa đơn vị vận chuyển. Có `id` -> sửa; tạo mới xong về danh sách. Quyền: carrier.write. */
export async function saveCarrierAction(fd: FormData): Promise<ActionResult<{ id: string }>> {
  const auth = await guard("carrier.write");
  if (!auth.ok) return auth;
  const raw = formToObject(fd, { bools: ["isActive"] });
  const idParsed = idSchema("đơn vị vận chuyển").optional().safeParse(raw.id ? raw.id : undefined);
  if (!idParsed.success) return zodFail(idParsed.error);
  const parsed = carrierSchema.safeParse(raw);
  if (!parsed.success) return zodFail(parsed.error);
  const c = parsed.data;
  const carrierId = idParsed.data;
  const t = await getT();

  const res = await runAction(async () => {
    const supabase = await createClient();
    const row = {
      name: c.name,
      contact: c.contact,
      rate_per_kg: c.ratePerKg,
      rate_currency: c.rateCurrency,
      weight_basis: c.weightBasis,
      volumetric_divisor: c.volumetricDivisor,
      min_fee: c.minFee,
      lead_time_days: c.leadTimeDays,
      tracking_url_tpl: c.trackingUrlTpl,
      note: c.note,
      is_active: c.isActive,
    };
    if (carrierId) {
      const { data, error } = await supabase.from("carriers").update(row).eq("id", carrierId).select("id");
      if (error) throw error;
      if (!data?.length) throw new UserError(t("masterData.carrier.error.notFound"));
      return { id: carrierId };
    }
    // `code` (CR-001…) do DB tự sinh.
    const { data, error } = await supabase.from("carriers").insert({ ...row, code: "" }).select("id").single();
    if (error) throw error;
    return { id: data.id };
  }, carrierId ? t("masterData.carrier.action.saved") : t("masterData.carrier.action.created"));

  if (res.ok) {
    revalidatePath("/carriers");
    revalidatePath(`/carriers/${res.data.id}`);
    if (!carrierId) redirect("/carriers");
  }
  return res;
}

/** Xoá hẳn đơn vị vận chuyển chưa có chứng từ nào dùng (RPC delete_carrier), xong về danh sách. Quyền: carrier.delete. */
export async function deleteCarrierAction(fd: FormData): Promise<ActionResult> {
  const auth = await guard("carrier.delete");
  if (!auth.ok) return auth;
  const parsed = deleteRecordSchema("đơn vị vận chuyển").safeParse(formToObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const res = await runAction(async () => {
    const supabase = await createClient();
    const { error } = await supabase.rpc("delete_carrier", { p_id: parsed.data.id });
    if (error) throw error;
  });
  if (res.ok) {
    revalidatePath("/carriers");
    redirect("/carriers");
  }
  return res;
}
