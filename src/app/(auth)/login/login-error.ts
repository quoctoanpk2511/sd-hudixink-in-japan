import { isAuthApiError } from "@supabase/supabase-js";

export const WRONG_CREDENTIALS = "Email hoặc mật khẩu không đúng";
export const AUTH_UNREACHABLE = "Không kết nối được máy chủ đăng nhập. Vui lòng thử lại sau.";

/**
 * Thông báo cho lỗi signInWithPassword. Chỉ báo "sai mật khẩu" khi máy chủ thật sự từ chối
 * (lỗi API 4xx); mất kết nối / máy chủ lỗi không được hiện thành sai mật khẩu.
 */
export function loginErrorMessage(error: unknown): string {
  if (isAuthApiError(error) && error.code === "user_banned") return "Tài khoản đã bị khoá. Liên hệ Super Admin.";
  if (isAuthApiError(error) && error.code === "email_not_confirmed") {
    return "Tài khoản chưa được kích hoạt. Liên hệ Super Admin.";
  }
  if (isAuthApiError(error) && error.status >= 400 && error.status < 500 && error.status !== 429) {
    return WRONG_CREDENTIALS;
  }
  if (isAuthApiError(error) && error.status === 429) {
    return "Đăng nhập sai quá nhiều lần. Vui lòng thử lại sau ít phút.";
  }
  // Mất kết nối (AuthRetryableFetchError), máy chủ 5xx, lỗi không rõ.
  return AUTH_UNREACHABLE;
}
