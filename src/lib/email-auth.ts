import "server-only";
import { createClient as createPlainClient, isAuthApiError } from "@supabase/supabase-js";
import type { Messages } from "@/i18n/messages";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireSupabaseEnv } from "@/lib/supabase/env";

/** Khoá từ điển `auth.code.errors.*`. */
export type CodeErrorKey = keyof Messages["auth"]["code"]["errors"];

/** Người quản lý đã bật tính năng gửi email chưa (đọc được cả khi chưa đăng nhập). Lỗi bất kỳ = chưa bật. */
export async function isEmailEnabled(): Promise<boolean> {
  try {
    const { data } = await createAdminClient().from("app_settings").select("value").eq("key", "email_enabled").maybeSingle();
    return data?.value === true;
  } catch {
    return false;
  }
}

/** Ghi nhận người dùng sở hữu email này. Chỉ gọi sau khi Supabase Auth đã xác nhận mã. */
export async function markEmailVerified(userId: string): Promise<void> {
  const { error } = await createAdminClient()
    .from("profiles")
    .update({ email_verified_at: new Date().toISOString() })
    .eq("id", userId);
  if (error) throw error;
}

/**
 * Gửi mã xác minh (6–8 số, theo cấu hình Supabase). Client riêng, không lưu phiên: việc gửi mã không được đụng tới cookie đăng nhập.
 * `verify` = xác minh email, `recovery` = đặt lại mật khẩu.
 */
export async function sendEmailCode(email: string, purpose: "verify" | "recovery"): Promise<CodeErrorKey | null> {
  const { url, key } = requireSupabaseEnv();
  const { auth } = createPlainClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
  const { error } =
    purpose === "verify"
      ? await auth.signInWithOtp({ email, options: { shouldCreateUser: false } })
      : await auth.resetPasswordForEmail(email);
  if (!error) return null;
  if (isAuthApiError(error) && error.status === 429) return "rateLimited";
  // Không để lộ email nào có tài khoản: lỗi 4xx khác coi như đã gửi.
  if (purpose === "recovery" && isAuthApiError(error) && error.status < 500) return null;
  return "sendFailed";
}

/** Lỗi khi kiểm tra mã -> khoá từ điển. */
export function codeErrorKey(error: unknown): CodeErrorKey {
  if (isAuthApiError(error) && error.status === 429) return "rateLimited";
  if (isAuthApiError(error) && error.status < 500) return "wrongCode";
  return "unreachable";
}
