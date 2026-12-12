import { AuthApiError, AuthRetryableFetchError } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { changePasswordSchema, firstErrorKey, updateErrorKey, verifyErrorKey } from "./password-schema";

const parse = (v: Record<string, unknown>) => {
  const r = changePasswordSchema.safeParse(v);
  return r.success ? "ok" : firstErrorKey(r.error.issues);
};

describe("changePasswordSchema", () => {
  it("accepts a valid change", () => {
    expect(parse({ current: "old-pass", password: "new-pass-1", confirm: "new-pass-1" })).toBe("ok");
  });
  it("requires the current password", () => {
    expect(parse({ current: "", password: "new-pass-1", confirm: "new-pass-1" })).toBe("currentRequired");
    expect(parse({ current: null, password: "new-pass-1", confirm: "new-pass-1" })).toBe("currentRequired");
  });
  it("enforces 8–72 characters", () => {
    expect(parse({ current: "old", password: "short", confirm: "short" })).toBe("passwordLength");
    const long = "x".repeat(73);
    expect(parse({ current: "old", password: long, confirm: long })).toBe("passwordLength");
    // 30 ký tự có dấu ≈ 84 byte: vượt giới hạn 72 byte của máy chủ dù chỉ 30 ký tự.
    const vi = "ậẩởđấ".repeat(6);
    expect(vi.length).toBeLessThanOrEqual(72);
    expect(parse({ current: "old", password: vi, confirm: vi })).toBe("passwordLength");
  });
  it("requires matching confirmation", () => {
    expect(parse({ current: "old-pass", password: "new-pass-1", confirm: "new-pass-2" })).toBe("mismatch");
  });
  it("rejects reusing the current password", () => {
    expect(parse({ current: "same-pass", password: "same-pass", confirm: "same-pass" })).toBe("samePassword");
  });
});

describe("error keys", () => {
  it("maps current-password check errors", () => {
    expect(verifyErrorKey(new AuthApiError("Invalid login credentials", 400, "invalid_credentials"))).toBe("wrongCurrent");
    expect(verifyErrorKey(new AuthApiError("Too many", 429, "over_request_rate_limit"))).toBe("rateLimited");
    expect(verifyErrorKey(new AuthRetryableFetchError("offline", 0))).toBe("unreachable");
    expect(verifyErrorKey(new AuthApiError("boom", 500, undefined))).toBe("unreachable");
  });
  it("maps update errors", () => {
    expect(updateErrorKey(new AuthApiError("same", 422, "same_password"))).toBe("samePassword");
    expect(updateErrorKey(new AuthApiError("weak", 422, "weak_password"))).toBe("weakPassword");
    expect(updateErrorKey(new AuthApiError("reauth", 401, "reauthentication_needed"))).toBe("reauthNeeded");
    expect(updateErrorKey(new AuthApiError("Password cannot be longer than 72 characters", 422, "validation_failed"))).toBe("passwordLength");
    expect(updateErrorKey(new AuthApiError("required", 400, "current_password_required"))).toBe("currentRequired");
    expect(updateErrorKey(new AuthApiError("mismatch", 400, "current_password_mismatch"))).toBe("wrongCurrent");
    expect(updateErrorKey(new Error("x"))).toBe("unreachable");
  });
});
