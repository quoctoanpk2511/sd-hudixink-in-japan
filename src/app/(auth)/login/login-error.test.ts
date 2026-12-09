import { AuthApiError, AuthRetryableFetchError, AuthUnknownError } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { MESSAGES } from "@/i18n/messages";
import { loginErrorKey } from "./login-error";

describe("loginErrorKey", () => {
  it("sai email / mật khẩu (400 invalid_credentials) → báo sai thông tin", () => {
    expect(loginErrorKey(new AuthApiError("Invalid login credentials", 400, "invalid_credentials"))).toBe("wrongCredentials");
  });
  it("không kết nối được máy chủ → không báo sai mật khẩu", () => {
    expect(loginErrorKey(new AuthRetryableFetchError("fetch failed", 0))).toBe("unreachable");
    expect(loginErrorKey(new AuthApiError("boom", 500, undefined))).toBe("unreachable");
    expect(loginErrorKey(new AuthUnknownError("x", new Error("x")))).toBe("unreachable");
  });
  it("tài khoản bị khoá / chưa kích hoạt → không báo sai mật khẩu", () => {
    expect(loginErrorKey(new AuthApiError("banned", 400, "user_banned"))).toBe("locked");
    expect(loginErrorKey(new AuthApiError("nc", 400, "email_not_confirmed"))).toBe("notActivated");
  });
  it("bị giới hạn tần suất (429) → báo thử lại sau", () => {
    expect(loginErrorKey(new AuthApiError("rate", 429, "over_request_rate_limit"))).toBe("rateLimited");
  });
  it("mọi mã lỗi có bản dịch VI và EN", () => {
    for (const key of ["wrongCredentials", "unreachable", "locked", "notActivated", "rateLimited"] as const) {
      expect(MESSAGES.vi.auth.errors[key]).toBeTruthy();
      expect(MESSAGES.en.auth.errors[key]).toBeTruthy();
    }
  });
});
