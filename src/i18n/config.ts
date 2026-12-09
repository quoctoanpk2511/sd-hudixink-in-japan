/** Ngôn ngữ giao diện. Mặc định tiếng Việt; tiếng Anh dùng thuật ngữ SAP (docs/GLOSSARY.md). */
export const LOCALES = ["vi", "en"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "vi";
/** Cookie lưu lựa chọn trên trình duyệt (đồng bộ từ hồ sơ người dùng khi đăng nhập / đổi ngôn ngữ). */
export const LOCALE_COOKIE = "hdx_locale";

export function isLocale(v: unknown): v is Locale {
  return typeof v === "string" && (LOCALES as readonly string[]).includes(v);
}

export function toLocale(v: unknown): Locale {
  return isLocale(v) ? v : DEFAULT_LOCALE;
}

/** Locale cho Intl (định dạng số, ngày). Tiền VND vẫn hiện đầy đủ "1.250.000 ₫" ở cả hai ngôn ngữ. */
export const INTL_LOCALE: Record<Locale, string> = { vi: "vi-VN", en: "en-GB" };
