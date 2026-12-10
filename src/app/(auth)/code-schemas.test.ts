import { describe, expect, it } from "vitest";
import { newPasswordSchema, sendCodeSchema, verifyCodeSchema } from "./code-schemas";

describe("mã xác minh email", () => {
  it("nhận đúng 6 số, bỏ khoảng trắng", () => {
    expect(verifyCodeSchema.parse({ code: " 123 456 " }).code).toBe("123456");
    for (const code of ["12345", "1234567", "abcdef", "", null]) expect(verifyCodeSchema.safeParse({ code }).success).toBe(false);
  });
  it("mật khẩu mới 8–72 ký tự, email hợp lệ", () => {
    const base = { email: "a@b.vn", code: "123456" };
    expect(newPasswordSchema.safeParse({ ...base, password: "12345678" }).success).toBe(true);
    expect(newPasswordSchema.safeParse({ ...base, password: "1234567" }).success).toBe(false);
    expect(newPasswordSchema.safeParse({ ...base, password: "x".repeat(73) }).success).toBe(false);
    expect(sendCodeSchema.safeParse({ email: "abc" }).success).toBe(false);
  });
});
