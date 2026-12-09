import { AuthApiError, AuthRetryableFetchError, AuthUnknownError } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { AUTH_UNREACHABLE, WRONG_CREDENTIALS, loginErrorMessage } from "./login-error";

describe("loginErrorMessage", () => {
  it("sai email / mật khẩu (400 invalid_credentials) → báo sai thông tin", () => {
    expect(loginErrorMessage(new AuthApiError("Invalid login credentials", 400, "invalid_credentials"))).toBe(
      WRONG_CREDENTIALS,
    );
  });
  it("không kết nối được máy chủ → không báo sai mật khẩu", () => {
    expect(loginErrorMessage(new AuthRetryableFetchError("fetch failed", 0))).toBe(AUTH_UNREACHABLE);
    expect(loginErrorMessage(new AuthApiError("boom", 500, undefined))).toBe(AUTH_UNREACHABLE);
    expect(loginErrorMessage(new AuthUnknownError("x", new Error("x")))).toBe(AUTH_UNREACHABLE);
  });
  it("tài khoản bị khoá / chưa kích hoạt → không báo sai mật khẩu", () => {
    expect(loginErrorMessage(new AuthApiError("banned", 400, "user_banned"))).toMatch(/bị khoá/);
    expect(loginErrorMessage(new AuthApiError("nc", 400, "email_not_confirmed"))).toMatch(/chưa được kích hoạt/);
  });
  it("bị giới hạn tần suất (429) → báo thử lại sau", () => {
    expect(loginErrorMessage(new AuthApiError("rate", 429, "over_request_rate_limit"))).toMatch(/thử lại sau/);
  });
});
