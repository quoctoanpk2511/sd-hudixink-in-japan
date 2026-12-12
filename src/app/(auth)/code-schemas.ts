import { z } from "zod";

const email = z.email({ error: "invalidEmail" });
/** Mã 6 số; bỏ khoảng trắng người dùng dán kèm. */
const code = z.preprocess(
  (v) => (typeof v === "string" ? v.replace(/\s/g, "") : v),
  z.string({ error: "codeFormat" }).regex(/^\d{6}$/, { error: "codeFormat" }),
);

export const sendCodeSchema = z.object({ email });
export const verifyCodeSchema = z.object({ code });
export const newPasswordSchema = z.object({
  email,
  code,
  password: z.string({ error: "passwordLength" }).min(8, { error: "passwordLength" }).max(72, { error: "passwordLength" }),
});
