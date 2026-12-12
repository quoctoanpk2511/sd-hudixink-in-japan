import { z } from "zod";

const email = z.email({ error: "invalidEmail" });
/** Mã OTP 6–8 số (local mặc định 6, Supabase Cloud mặc định 8); bỏ khoảng trắng người dùng dán kèm. */
const code = z.preprocess(
  (v) => (typeof v === "string" ? v.replace(/\s/g, "") : v),
  z.string({ error: "codeFormat" }).regex(/^\d{6,8}$/, { error: "codeFormat" }),
);

export const sendCodeSchema = z.object({ email });
export const verifyCodeSchema = z.object({ code });
export const newPasswordSchema = z.object({
  email,
  code,
  password: z.string({ error: "passwordLength" }).min(8, { error: "passwordLength" }).max(72, { error: "passwordLength" }),
});
