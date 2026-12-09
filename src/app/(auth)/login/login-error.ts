import { isAuthApiError } from "@supabase/supabase-js";
import type { Messages } from "@/i18n/messages";

/** Mã lỗi đăng nhập = khoá từ điển `auth.errors.*` (dịch ở form theo ngôn ngữ). */
export type LoginErrorKey = keyof Messages["auth"]["errors"];

/**
 * Mã lỗi cho signInWithPassword. Chỉ báo "sai mật khẩu" khi máy chủ thật sự từ chối
 * (lỗi API 4xx); mất kết nối / máy chủ lỗi không được hiện thành sai mật khẩu.
 */
export function loginErrorKey(error: unknown): LoginErrorKey {
  if (isAuthApiError(error) && error.code === "user_banned") return "locked";
  if (isAuthApiError(error) && error.code === "email_not_confirmed") return "notActivated";
  if (isAuthApiError(error) && error.status === 429) return "rateLimited";
  if (isAuthApiError(error) && error.status >= 400 && error.status < 500) return "wrongCredentials";
  // Mất kết nối (AuthRetryableFetchError), máy chủ 5xx, lỗi không rõ.
  return "unreachable";
}
