"use server";

import { revalidatePath } from "next/cache";
import { can, getCurrentUser, PermissionError } from "@/lib/auth";
import { runAction, zodFail, type ActionResult } from "@/lib/action-result";
import type { Permission } from "@/lib/permissions";
import { bankSettingsSchema, fxRateSchema, purchaseCurrencySchema } from "@/lib/schemas";
import { getT } from "@/i18n/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { UserError } from "@/lib/user-error";
import { markupSchema, toMarkupEntries } from "./markup-input";
import { defaultsSchema, formDataToObject, toSettingEntries } from "./defaults-input";

/** Kiểm tra quyền (một trong các quyền) bên trong runAction để lỗi thành ActionResult. */
function gate(perms: Permission[]) {
  return runAction(async () => {
    const user = await getCurrentUser();
    if (!can(user, { anyOf: perms })) throw new PermissionError(perms[0]);
  });
}

/** Tỷ giá: cần settings.fx hoặc settings.write (RLS kiểm tra lại ở DB). */
export async function updateFxRateAction(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const t = await getT();
  const allowed = await gate(["settings.fx", "settings.write"]);
  if (!allowed.ok) return allowed;
  const parsed = fxRateSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) return zodFail(parsed.error);

  const result = await runAction(async () => {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("app_settings")
      .update({ value: parsed.data.fxRate })
      .eq("key", "fx_rate_jpy_vnd")
      .select("key");
    if (error) throw error;
    if (!data?.length) throw new PermissionError("settings.fx");
  }, t("settings.fx.saved"));
  if (result.ok) revalidatePath("/settings");
  return result;
}

/** % lãi mặc định và theo nhóm khách: cần settings.markup hoặc settings.write. Không đổi chứng từ cũ. */
export async function updateMarkupAction(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const t = await getT();
  const allowed = await gate(["settings.markup", "settings.write"]);
  if (!allowed.ok) return allowed;
  const parsed = markupSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) return zodFail(parsed.error);

  const result = await runAction(async () => {
    const supabase = await createClient();
    for (const { key, value } of toMarkupEntries(parsed.data)) {
      const { data, error } = await supabase.from("app_settings").update({ value }).eq("key", key).select("key");
      if (error) throw error;
      if (!data?.length) throw new PermissionError("settings.markup");
    }
  }, t("settings.markup.saved"));
  if (result.ok) revalidatePath("/settings");
  return result;
}

/** Các cài đặt mặc định: cần settings.write. */
export async function updateDefaultsAction(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const t = await getT();
  const allowed = await gate(["settings.write"]);
  if (!allowed.ok) return allowed;
  const parsed = defaultsSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) return zodFail(parsed.error);

  const result = await runAction(async () => {
    const supabase = await createClient();
    for (const { key, value } of toSettingEntries(parsed.data)) {
      const { data, error } = await supabase.from("app_settings").update({ value }).eq("key", key).select("key");
      if (error) throw error;
      if (!data?.length) throw new PermissionError("settings.write");
    }
  }, t("settings.defaults.saved"));
  if (result.ok) revalidatePath("/settings");
  return result;
}

/** Tiền tệ nhập giá mua: cần settings.write. Chỉ áp dụng cho lần ghi giá mua mới. */
export async function updatePurchaseCurrencyAction(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const t = await getT();
  const allowed = await gate(["settings.write"]);
  if (!allowed.ok) return allowed;
  const parsed = purchaseCurrencySchema.safeParse(formDataToObject(formData));
  if (!parsed.success) return zodFail(parsed.error);

  const result = await runAction(async () => {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("app_settings")
      .update({ value: parsed.data.purchaseCurrency })
      .eq("key", "purchase_currency")
      .select("key");
    if (error) throw error;
    if (!data?.length) throw new PermissionError("settings.write");
  }, t("settings.costCurrency.saved"));
  if (result.ok) {
    revalidatePath("/settings");
    revalidatePath("/purchases");
    revalidatePath("/orders");
  }
  return result;
}

/** Tài khoản nhận tiền VietQR + tiền tố nội dung: cần settings.write. Để trống = xoá cấu hình. */
export async function updateBankSettingsAction(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const t = await getT();
  const allowed = await gate(["settings.write"]);
  if (!allowed.ok) return allowed;
  const parsed = bankSettingsSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) return zodFail(parsed.error);
  const d = parsed.data;

  const result = await runAction(async () => {
    const supabase = await createClient();
    // Json null không ghi được qua PostgREST; "" được đọc như chưa cấu hình (xem getBankSettings).
    const entries: { key: string; value: string }[] = [
      { key: "bank_bin", value: d.bin ?? "" },
      { key: "bank_account_no", value: d.accountNo ?? "" },
      { key: "bank_account_name", value: d.accountName ?? "" },
      { key: "payment_content_prefix", value: d.prefix },
    ];
    for (const { key, value } of entries) {
      const { data, error } = await supabase.from("app_settings").update({ value }).eq("key", key).select("key");
      if (error) throw error;
      if (!data?.length) throw new PermissionError("settings.write");
    }
  }, t("settings.bank.saved"));
  if (result.ok) {
    revalidatePath("/settings");
    revalidatePath("/receivables");
  }
  return result;
}

/**
 * Bật / tắt xác minh email. Cần settings.write. Chỉ bật được khi chính người bật đã xác minh email của mình:
 * đó là bằng chứng máy chủ gửi được thư, tránh khoá cả nhóm ở ngoài.
 */
export async function updateEmailEnabledAction(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const t = await getT();
  const allowed = await gate(["settings.write"]);
  if (!allowed.ok) return allowed;
  const enabled = formData.get("enabled") === "true";

  const result = await runAction(async () => {
    const supabase = await createClient();
    if (enabled) {
      const user = await getCurrentUser();
      createAdminClient(); // thiếu SUPABASE_SECRET_KEY thì báo lỗi ngay, không bật
      const { data } = await supabase.from("profiles").select("email_verified_at").eq("id", user.id).maybeSingle();
      if (!data?.email_verified_at) throw new UserError(t("settings.email.verifyFirst"));
    }
    const { data, error } = await supabase.from("app_settings").update({ value: enabled }).eq("key", "email_enabled").select("key");
    if (error) throw error;
    if (!data?.length) throw new PermissionError("settings.write");
  }, enabled ? t("settings.email.turnedOn") : t("settings.email.turnedOff"));
  if (result.ok) revalidatePath("/settings");
  return result;
}
