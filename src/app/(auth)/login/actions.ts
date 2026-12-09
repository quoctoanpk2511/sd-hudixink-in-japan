"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { writeLocaleCookie } from "@/i18n/actions";
import { isLocale } from "@/i18n/config";
import { createClient } from "@/lib/supabase/server";
import { loginErrorKey, type LoginErrorKey } from "./login-error";

export type LoginState = { errorKey?: LoginErrorKey; email?: string };

const LoginSchema = z.object({
  email: z.email({ error: "invalidEmail" }),
  password: z.string().min(1, { error: "passwordRequired" }),
});

export async function signIn(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const parsed = LoginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  const email = String(formData.get("email") ?? "");
  if (!parsed.success) {
    const msg = parsed.error.issues[0]?.message;
    return { errorKey: msg === "passwordRequired" ? "passwordRequired" : "invalidEmail", email };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { errorKey: loginErrorKey(error), email };
  if (!data.user) return { errorKey: "wrongCredentials", email };

  const { data: profile } = await supabase
    .from("profiles")
    .select("is_active, locale")
    .eq("id", data.user.id)
    .maybeSingle();
  if (!profile?.is_active) {
    await supabase.auth.signOut();
    return { errorKey: "locked", email };
  }
  // Ngôn ngữ nhớ theo tài khoản: đồng bộ sang cookie của trình duyệt đang dùng.
  if (isLocale(profile.locale)) await writeLocaleCookie(profile.locale);
  redirect("/");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
