/** Thông báo lỗi ở đây là khoá từ điển (như (auth)/code-schemas.ts), không phải câu tiếng Việt. */
import { isAuthApiError } from "@supabase/supabase-js";
import { z } from "zod";
import type { Messages } from "@/i18n/messages";

/** Mã lỗi đổi mật khẩu = khoá từ điển `account.password.errors.*`. */
export type ChangePasswordErrorKey = keyof Messages["account"]["password"]["errors"];

const newPassword = z
  .string({ error: "passwordLength" })
  .min(8, { error: "passwordLength" })
  // Máy chủ (bcrypt) giới hạn 72 BYTE: chữ có dấu tiếng Việt chiếm 2–3 byte mỗi ký tự.
  .refine((v) => new TextEncoder().encode(v).length <= 72, { error: "passwordLength" });

export const changePasswordSchema = z
  .object({
    current: z.string({ error: "currentRequired" }).min(1, { error: "currentRequired" }),
    password: newPassword,
    confirm: z.string({ error: "mismatch" }),
  })
  .refine((v) => v.password === v.confirm, { error: "mismatch", path: ["confirm"] })
  .refine((v) => v.password !== v.current, { error: "samePassword", path: ["password"] });

export function firstErrorKey(issues: readonly { message: string }[]): ChangePasswordErrorKey {
  return (issues[0]?.message ?? "unreachable") as ChangePasswordErrorKey;
}

/** Lỗi khi kiểm tra mật khẩu hiện tại (signInWithPassword). Chỉ báo "sai" khi máy chủ thật sự từ chối. */
export function verifyErrorKey(error: unknown): ChangePasswordErrorKey {
  if (isAuthApiError(error) && error.status === 429) return "rateLimited";
  if (isAuthApiError(error) && error.status >= 400 && error.status < 500) return "wrongCurrent";
  return "unreachable";
}

/** Lỗi khi ghi mật khẩu mới (updateUser). */
export function updateErrorKey(error: unknown): ChangePasswordErrorKey {
  if (isAuthApiError(error)) {
    if (error.code === "same_password") return "samePassword";
    if (error.code === "weak_password") return "weakPassword";
    if (error.code === "reauthentication_needed") return "reauthNeeded";
    // Máy chủ tự kiểm tra mật khẩu cũ (require_current_password).
    if (error.code === "current_password_required") return "currentRequired";
    if (error.code === "current_password_mismatch" || error.code === "invalid_credentials") return "wrongCurrent";
    if (error.code === "validation_failed" && /72/.test(error.message)) return "passwordLength";
    if (error.status === 429) return "rateLimited";
  }
  return "unreachable";
}
