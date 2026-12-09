import { I18nProvider } from "@/i18n/client";
import { getLocale } from "@/i18n/server";
import { LanguageSwitch } from "./language-switch";

/** Nút đổi ngôn ngữ đặt ở khung tĩnh: đọc cookie nên bọc trong <Suspense>. */
export async function LanguageSwitchLoader({ tone }: { tone?: "light" | "dark" }) {
  const locale = await getLocale();
  return (
    <I18nProvider locale={locale}>
      <LanguageSwitch tone={tone} />
    </I18nProvider>
  );
}
