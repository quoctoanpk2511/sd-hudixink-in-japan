import { getT } from "@/i18n/server";

/** Link "bỏ qua điều hướng" theo ngôn ngữ (đọc cookie: đặt trong <Suspense>). */
export async function SkipLink() {
  const t = await getT();
  return (
    <a
      href="#main"
      className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-primary-fg"
    >
      {t("nav.skipToContent")}
    </a>
  );
}
