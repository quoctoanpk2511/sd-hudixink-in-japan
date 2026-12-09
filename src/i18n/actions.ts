"use server";

import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { isLocale, LOCALE_COOKIE, type Locale } from "./config";

const ONE_YEAR = 60 * 60 * 24 * 365;

export async function writeLocaleCookie(locale: Locale): Promise<void> {
  const store = await cookies();
  store.set(LOCALE_COOKIE, locale, { path: "/", maxAge: ONE_YEAR, sameSite: "lax", httpOnly: true });
}

/**
 * Đổi ngôn ngữ giao diện: lưu vào hồ sơ (RPC set_my_locale, chỉ đổi hồ sơ của chính mình) để nhớ theo
 * tài khoản, và cookie để đọc nhanh mỗi request. Chưa đăng nhập (trang đăng nhập) thì chỉ lưu cookie.
 */
export async function setLocaleAction(locale: string): Promise<{ ok: boolean }> {
  if (!isLocale(locale)) return { ok: false };
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (data?.claims?.sub) {
    const { error } = await supabase.rpc("set_my_locale", { p_locale: locale });
    if (error) return { ok: false };
  }
  await writeLocaleCookie(locale);
  return { ok: true };
}
