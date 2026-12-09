"use client";

import { createContext, useContext, useEffect, useMemo, type ReactNode } from "react";
import { DEFAULT_LOCALE, type Locale } from "./config";
import { MESSAGES, type Messages } from "./messages";
import { createTranslator, type Translator } from "./translate";

type I18nValue = { locale: Locale; t: Translator<Messages> };

const I18nContext = createContext<I18nValue>({
  locale: DEFAULT_LOCALE,
  t: createTranslator(MESSAGES[DEFAULT_LOCALE]),
});

/**
 * Cấp ngôn ngữ cho Client Component. Chỉ truyền mã locale (từ điển đã nằm trong bundle client),
 * nên không phải tuần tự hoá cả từ điển qua props. Cũng cập nhật <html lang>.
 */
export function I18nProvider({ locale, children }: { locale: Locale; children: ReactNode }) {
  const value = useMemo(() => ({ locale, t: createTranslator(MESSAGES[locale], MESSAGES.vi) }), [locale]);
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useT(): Translator<Messages> {
  return useContext(I18nContext).t;
}

export function useLocale(): Locale {
  return useContext(I18nContext).locale;
}
