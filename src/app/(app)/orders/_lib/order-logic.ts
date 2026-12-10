import type { Messages } from "@/i18n/messages";
import type { Translator } from "@/i18n/translate";
import { ITEM_STATUSES, ITEM_TRANSITIONS, allowedNextStatuses, isItemStatus, type ItemStatusCode } from "@/lib/order-status";

/** Dòng hàng đã tách từ form (camelCase, khớp orderItemInputSchema trước khi parse). */
export type ParsedItemRow = { requestedText: string; variantId: string; qty: string; note: string };

/**
 * Map FormData -> danh sách dòng. Form gửi các field lặp lại cùng thứ tự:
 * item_text[], item_variant[], item_label[], item_qty[], item_note[].
 * Dòng hoàn toàn trống (không lời khách, không SKU) bị bỏ qua; dòng có SKU mà thiếu lời khách
 * dùng tên SKU (`item_label`) làm lời khách.
 */
export function parseItemRows(fd: FormData): ParsedItemRow[] {
  const get = (k: string) => fd.getAll(k).map((v) => (typeof v === "string" ? v : ""));
  const texts = get("item_text");
  const variants = get("item_variant");
  const labels = get("item_label");
  const qtys = get("item_qty");
  const notes = get("item_note");
  const n = Math.max(texts.length, variants.length, qtys.length);
  const rows: ParsedItemRow[] = [];
  for (let i = 0; i < n; i++) {
    const text = (texts[i] ?? "").trim();
    const variantId = (variants[i] ?? "").trim();
    const label = (labels[i] ?? "").trim();
    if (!text && !variantId) continue;
    rows.push({
      requestedText: text || label,
      variantId,
      qty: (qtys[i] ?? "").trim() || "1",
      note: (notes[i] ?? "").trim(),
    });
  }
  return rows;
}

/** camelCase (đã zod parse) -> snake_case cho RPC create_sales_order / add_order_items. */
export function toRpcItems(
  items: { requestedText: string; variantId: string | null; qty: number; note: string | null }[],
) {
  return items.map((it) => ({
    requested_text: it.requestedText,
    variant_id: it.variantId,
    qty: it.qty,
    note: it.note,
  }));
}

/** Tiền cọc yêu cầu > 0 mà chưa nhận đủ: hiển thị "Chờ cọc" (chỉ nhắc, không chặn). */
export function isAwaitingDeposit(required: number | null | undefined, received: number | null | undefined): boolean {
  const req = required ?? 0;
  return req > 0 && (received ?? 0) < req;
}

export function depositRemaining(required: number | null | undefined, received: number | null | undefined): number {
  return Math.max(0, (required ?? 0) - (received ?? 0));
}

/** Đếm số dòng theo trạng thái hàng (chỉ trạng thái có dòng), theo thứ tự vòng đời. */
export function groupByStatus(items: { status: string }[]): { status: ItemStatusCode; count: number }[] {
  const counts = new Map<ItemStatusCode, number>();
  for (const it of items) {
    if (isItemStatus(it.status)) counts.set(it.status, (counts.get(it.status) ?? 0) + 1);
  }
  return ITEM_STATUSES.filter((s) => counts.has(s)).map((s) => ({ status: s, count: counts.get(s)! }));
}

/** Trạng thái đích chung cho nhiều dòng đã chọn (giao các tập allowedNextStatuses). */
export function commonNextStatuses(statuses: readonly string[], permissions: readonly string[]): ItemStatusCode[] {
  if (statuses.length === 0) return [];
  const unique = [...new Set(statuses)];
  let common = allowedNextStatuses(unique[0]!, permissions);
  for (const s of unique.slice(1)) {
    const next = new Set(allowedNextStatuses(s, permissions));
    common = common.filter((c) => next.has(c));
  }
  return common;
}

export const NOTE_REQUIRED_STATUSES: readonly string[] = ["CANCELLED", "RETURNED"];

/** Dòng còn sửa được nội dung (chưa huỷ / trả / hoàn tất). */
export function isItemEditable(status: string): boolean {
  return !["CANCELLED", "RETURNED", "COMPLETED", "TRANSFERRED"].includes(status);
}

/** Phân loại dòng khi huỷ cả đơn: huỷ được, đã huỷ sẵn, hoặc chặn (đã gửi đi...). */
export function planCancelOrder(items: { id: string; status: string }[]): {
  cancellableIds: string[];
  blocking: string[];
} {
  const cancellableIds: string[] = [];
  const blocking: string[] = [];
  for (const it of items) {
    if (it.status === "CANCELLED" || it.status === "TRANSFERRED") continue;
    const next = isItemStatus(it.status) ? ITEM_TRANSITIONS[it.status] : [];
    if (next.includes("CANCELLED")) cancellableIds.push(it.id);
    else blocking.push(it.id);
  }
  return { cancellableIds, blocking };
}

/** Bỏ ký tự đặc biệt của bộ lọc PostgREST `.or()` / ilike. */
export function sanitizeSearch(q: string | undefined | null): string {
  return (q ?? "").replace(/[,()%*\\"'`:]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
}

/** 2 -> "2", 1.5 -> "1,5" (qty là numeric(10,2)). */
export function formatQty(qty: number | null | undefined): string {
  if (qty == null || Number.isNaN(qty)) return "—";
  return String(Math.round(qty * 100) / 100).replace(".", ",");
}

/** yyyy-MM-dd theo giờ Việt Nam. */
export function todayISO(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" }).format(now);
}

export const ORDER_STATUSES = ["OPEN", "COMPLETED", "CANCELLED"] as const;
export const ORDER_STATUS_TONE: Record<string, "ai" | "matcha" | "neutral"> = {
  OPEN: "ai",
  COMPLETED: "matcha",
  CANCELLED: "neutral",
};
/** Mã kênh đặt hàng; nhãn hiển thị: t(`enums.channel.${code}`). */
export const ORDER_CHANNEL_CODES = ["zalo", "facebook", "direct", "other"] as const;

export const REVIEW_REASON_UNMATCHED = "Chưa khớp sản phẩm";

/** Lý do "cần xác nhận" lưu ở DB bằng tiếng Việt; hiển thị theo ngôn ngữ khi là câu mặc định của hệ thống. */
export function displayReviewReason(reason: string | null | undefined, t: Translator<Messages>): string | null {
  if (!reason) return null;
  return reason === REVIEW_REASON_UNMATCHED ? t("orders.unmatchedReason") : reason;
}
