import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { LOCALE_COOKIE, toLocale, type Locale } from "./config";
import { MESSAGES, type Messages } from "./messages";
import { createTranslator, type Translator } from "./translate";

/**
 * Ngôn ngữ của request hiện tại (cookie, đồng bộ từ hồ sơ người dùng). Đọc cookie là request-time:
 * chỉ gọi bên trong <Suspense> (cacheComponents).
 */
export const getLocale = cache(async (): Promise<Locale> => {
  const store = await cookies();
  return toLocale(store.get(LOCALE_COOKIE)?.value);
});

/** Hàm t() cho Server Component / Server Action. */
export async function getT(): Promise<Translator<Messages>> {
  const locale = await getLocale();
  return createTranslator(MESSAGES[locale], MESSAGES.vi);
}

export async function getMessages(): Promise<{ locale: Locale; messages: Messages }> {
  const locale = await getLocale();
  return { locale, messages: MESSAGES[locale] };
}
