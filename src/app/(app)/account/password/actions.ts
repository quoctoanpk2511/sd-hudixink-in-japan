"use server";

import { createClient as createPlainClient } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { getSessionEmail } from "@/lib/auth";
import { requireSupabaseEnv } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import { changePasswordSchema, firstErrorKey, updateErrorKey, verifyErrorKey, type ChangePasswordErrorKey } from "./password-schema";

export type ChangePasswordState = { errorKey?: ChangePasswordErrorKey; done?: boolean };

/** Người đang đăng nhập tự đổi mật khẩu của mình: phải nhập đúng mật khẩu hiện tại. */
export async function changePassword(_prev: ChangePasswordState, formData: FormData): Promise<ChangePasswordState> {
  const me = await getSessionEmail();
  if (!me) redirect("/login?reason=inactive");

  const parsed = changePasswordSchema.safeParse({
    current: formData.get("current"),
    password: formData.get("password"),
    confirm: formData.get("confirm"),
  });
  if (!parsed.success) return { errorKey: firstErrorKey(parsed.error.issues) };

  // Kiểm tra mật khẩu hiện tại bằng client riêng, không đụng cookie phiên đang dùng. Máy chủ cũng tự kiểm tra
  // lại (require_current_password); bước này giữ để báo lỗi rõ ràng khi cloud chưa bật tuỳ chọn đó.
  const { url, key } = requireSupabaseEnv();
  const probe = createPlainClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: check, error: checkError } = await probe.auth.signInWithPassword({
    email: me.email,
    password: parsed.data.current,
  });
  if (checkError) return { errorKey: verifyErrorKey(checkError) };
  if (check.user?.id !== me.id) return { errorKey: "wrongCurrent" };

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({
    password: parsed.data.password,
    current_password: parsed.data.current,
  });
  if (error) return { errorKey: updateErrorKey(error) };

  // Đăng xuất các thiết bị khác (kể cả phiên kiểm tra ở trên); thiết bị này vẫn đăng nhập.
  const { error: signOutError } = await supabase.auth.signOut({ scope: "others" });
  // Mật khẩu đã đổi xong; chỉ ghi log nếu chưa thu hồi được phiên của thiết bị khác.
  if (signOutError) console.error("changePassword: signOut others failed", signOutError.code ?? signOutError.message);
  return { done: true };
}
