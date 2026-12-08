import { formatJPY, formatVND } from "@/lib/format";

export const WEIGHT_BASIS_LABEL: Record<string, string> = {
  actual: "Cân thật",
  volumetric: "Cân quy đổi",
  max: "Lấy số lớn hơn",
};

export const CURRENCY_LABEL: Record<string, string> = { VND: "VND (₫)", JPY: "JPY (¥)" };

/** Tiền theo đúng tiền tệ của carrier; null -> "—". */
export function formatMoneyIn(currency: string, value: number | null | undefined): string {
  return currency === "JPY" ? formatJPY(value) : formatVND(value);
}

/** "130.000 ₫/kg" hoặc "¥1,500/kg"; thiếu đơn giá -> "—". */
export function formatRatePerKg(currency: string, rate: number | null | undefined): string {
  if (rate == null) return "—";
  return `${formatMoneyIn(currency, rate)}/kg`;
}

/** Đổi `{tracking_no}` trong mẫu link thành link tra cứu; mẫu rỗng -> null. */
export function buildTrackingUrl(template: string | null | undefined, trackingNo: string): string | null {
  if (!template || !trackingNo) return null;
  return template.replace(/\{tracking_no\}/g, encodeURIComponent(trackingNo));
}
