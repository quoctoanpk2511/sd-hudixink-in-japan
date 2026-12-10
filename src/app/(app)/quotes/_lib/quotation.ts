import type { StatusTone } from "@/components/ui/status-badge";
import { buildQuoteMessage } from "@/lib/quote-text";

export const QUOTATION_STATUSES = ["DRAFT", "SENT", "CONVERTED", "REJECTED", "CANCELLED"] as const;
export type QuotationStatus = (typeof QUOTATION_STATUSES)[number];

export function isQuotationStatus(v: string | null | undefined): v is QuotationStatus {
  return (QUOTATION_STATUSES as readonly string[]).includes(v ?? "");
}

export const QUOTATION_TONE: Record<QuotationStatus, StatusTone> = {
  DRAFT: "neutral",
  SENT: "ai",
  CONVERTED: "matcha",
  REJECTED: "shu",
  CANCELLED: "neutral",
};

/** Thao tác còn làm được theo trạng thái (khớp set_quotation_status / convert_quotation / save_quotation). */
export function quotationActions(status: string) {
  const live = status === "DRAFT" || status === "SENT";
  return {
    edit: live,
    send: status === "DRAFT",
    convert: live,
    reject: live,
    cancel: live || status === "REJECTED",
    reopen: status === "REJECTED",
  };
}

/** Báo giá đang chờ khách mà đã quá ngày hiệu lực. Ngày dạng yyyy-MM-dd. */
export function isQuotationExpired(status: string, validUntil: string | null, today: string): boolean {
  return (status === "DRAFT" || status === "SENT") && validUntil !== null && validUntil < today;
}

export type QuotationTextLine = { name: string; qty: number; unitPrice: number | null };

/** Tin nhắn gửi khách (luôn tiếng Việt). Rỗng khi chưa mục nào có giá. */
export function buildQuotationText(i: {
  customerName: string;
  qtNumber: string;
  validUntil: string | null;
  lines: readonly QuotationTextLine[];
}): string {
  const lines = i.lines.flatMap((l) => (l.unitPrice == null ? [] : [{ name: l.name, qty: l.qty, unitPriceVnd: l.unitPrice }]));
  if (lines.length === 0) return "";
  const text = buildQuoteMessage({ customerName: i.customerName, soNumber: i.qtNumber, docLabel: "báo giá", lines });
  return i.validUntil ? `${text} Giá áp dụng đến ${i.validUntil.split("-").reverse().join("/")}.` : text;
}
