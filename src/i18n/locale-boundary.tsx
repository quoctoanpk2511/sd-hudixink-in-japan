import { I18nProvider } from "./client";
import { getLocale } from "./server";
import type { ReactNode } from "react";

/** Cấp ngôn ngữ (đọc cookie) cho mọi Client Component bên dưới. Đặt trong <Suspense>. */
export async function LocaleBoundary({ children }: { children: ReactNode }) {
  const locale = await getLocale();
  return <I18nProvider locale={locale}>{children}</I18nProvider>;
}
