"use server";

import { redirect } from "next/navigation";
import { getSessionEmail } from "@/lib/auth";
import { codeErrorKey, isEmailEnabled, markEmailVerified, sendEmailCode, type CodeErrorKey } from "@/lib/email-auth";
import { createClient } from "@/lib/supabase/server";
import { newPasswordSchema, sendCodeSchema, verifyCodeSchema } from "./code-schemas";

export type CodeState = { sent?: boolean; email?: string; errorKey?: CodeErrorKey };

const firstKey = (issues: readonly { message: string }[]) => (issues[0]?.message ?? "unreachable") as CodeErrorKey;

/** Gửi mã xác minh tới email của người đang đăng nhập. */
export async function sendVerifyCode(prev: CodeState): Promise<CodeState> {
  const me = await getSessionEmail();
  if (!me) redirect("/login");
  const errorKey = await sendEmailCode(me.email, "verify");
  return errorKey ? { ...prev, errorKey } : { sent: true };
}

/** Kiểm tra mã rồi ghi nhận email đã xác minh. */
export async function verifyEmailCode(_prev: CodeState, formData: FormData): Promise<CodeState> {
  const me = await getSessionEmail();
  if (!me) redirect("/login");
  const parsed = verifyCodeSchema.safeParse({ code: formData.get("code") });
  if (!parsed.success) return { sent: true, errorKey: firstKey(parsed.error.issues) };
  const supabase = await createClient();
  const { data, error } = await supabase.auth.verifyOtp({ email: me.email, token: parsed.data.code, type: "email" });
  if (error || data.user?.id !== me.id) return { sent: true, errorKey: codeErrorKey(error) };
  try {
    await markEmailVerified(me.id);
  } catch {
    return { sent: true, errorKey: "unreachable" };
  }
  redirect(formData.get("setup") ? "/settings?tab=security" : "/");
}

/** Quên mật khẩu, bước 1: gửi mã. Luôn báo đã gửi, không tiết lộ email có tài khoản hay không. */
export async function sendResetCode(_prev: CodeState, formData: FormData): Promise<CodeState> {
  const email = String(formData.get("email") ?? "").trim();
  if (!(await isEmailEnabled())) return { email, errorKey: "disabled" };
  const parsed = sendCodeSchema.safeParse({ email });
  if (!parsed.success) return { email, errorKey: firstKey(parsed.error.issues) };
  const errorKey = await sendEmailCode(parsed.data.email, "recovery");
  return errorKey ? { email, errorKey } : { email, sent: true };
}

/** Quên mật khẩu, bước 2: kiểm tra mã và đặt mật khẩu mới (cũng là xác minh email). */
export async function resetPassword(_prev: CodeState, formData: FormData): Promise<CodeState> {
  const email = String(formData.get("email") ?? "").trim();
  const back: CodeState = { email, sent: true };
  if (!(await isEmailEnabled())) return { ...back, errorKey: "disabled" };
  const parsed = newPasswordSchema.safeParse({ email, code: formData.get("code"), password: formData.get("password") });
  if (!parsed.success) return { ...back, errorKey: firstKey(parsed.error.issues) };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.verifyOtp({ email, token: parsed.data.code, type: "recovery" });
  if (error || !data.user) return { ...back, errorKey: codeErrorKey(error) };

  const { data: profile } = await supabase.from("profiles").select("is_active").eq("id", data.user.id).maybeSingle();
  if (!profile?.is_active) {
    await supabase.auth.signOut();
    return { ...back, errorKey: "locked" };
  }
  const { error: pwError } = await supabase.auth.updateUser({ password: parsed.data.password });
  // Trùng mật khẩu cũ cũng là mật khẩu người dùng muốn: coi như xong.
  if (pwError && pwError.code !== "same_password") {
    await supabase.auth.signOut();
    return { email, errorKey: pwError.code === "weak_password" ? "weakPassword" : "unreachable" };
  }
  // Đăng xuất các thiết bị khác đang dùng mật khẩu cũ.
  await supabase.auth.signOut({ scope: "others" });
  try {
    await markEmailVerified(data.user.id);
  } catch {
    // Mật khẩu đã đổi xong; chỉ là lần đăng nhập tới sẽ hỏi xác minh lại.
  }
  redirect("/");
}
