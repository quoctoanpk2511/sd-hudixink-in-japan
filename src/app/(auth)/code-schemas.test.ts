import { describe, expect, it } from "vitest";
import { newPasswordSchema, sendCodeSchema, verifyCodeSchema } from "./code-schemas";

describe("mã xác minh email", () => {
  it("nhận mã 6–8 số (local 6, cloud mặc định 8), bỏ khoảng trắng", () => {
    expect(verifyCodeSchema.parse({ code: " 123 456 " }).code).toBe("123456");
    expect(verifyCodeSchema.parse({ code: "1234 5678" }).code).toBe("12345678");
    expect(verifyCodeSchema.safeParse({ code: "1234567" }).success).toBe(true);
    for (const code of ["12345", "123456789", "abcdef", "", null]) expect(verifyCodeSchema.safeParse({ code }).success).toBe(false);
  });
  it("mật khẩu mới 8–72 ký tự, email hợp lệ", () => {
    const base = { email: "a@b.vn", code: "123456" };
    expect(newPasswordSchema.safeParse({ ...base, password: "12345678" }).success).toBe(true);
    expect(newPasswordSchema.safeParse({ ...base, password: "1234567" }).success).toBe(false);
    expect(newPasswordSchema.safeParse({ ...base, password: "x".repeat(73) }).success).toBe(false);
    expect(sendCodeSchema.safeParse({ email: "abc" }).success).toBe(false);
  });
});
