import { formatVND } from "@/lib/format";
import { ITEM_STATUS_LABEL, PRICE_STATUS_LABEL, isItemStatus, type PriceStatusCode } from "@/lib/order-status";

export type HistoryRow = {
  id: number;
  order_item_id: string;
  field: string;
  old_value: string | null;
  new_value: string | null;
  note: string | null;
  changed_at: string;
  changed_by: string | null;
};

export type HistoryContext = {
  /** batch_id -> mã đợt */
  batchCodes: ReadonlyMap<string, string>;
};

export type HistoryEntry = {
  id: number;
  itemId: string;
  at: string;
  by: string | null;
  title: string;
  from: string | null;
  to: string | null;
  note: string | null;
};

const FIELD_TITLE: Record<string, string> = {
  status: "Trạng thái hàng",
  price_status: "Trạng thái giá",
  unit_price_vnd: "Giá bán/đv",
  batch_id: "Đợt",
};

function statusLabel(v: string | null): string | null {
  if (v == null) return null;
  return isItemStatus(v) ? ITEM_STATUS_LABEL[v] : v;
}

function priceStatusLabel(v: string | null): string | null {
  if (v == null) return null;
  return v in PRICE_STATUS_LABEL ? PRICE_STATUS_LABEL[v as PriceStatusCode] : v;
}

/** Chuyển một dòng order_item_history thành nội dung hiển thị tiếng Việt. */
export function describeHistory(row: HistoryRow, ctx: HistoryContext, userNames: ReadonlyMap<string, string>): HistoryEntry {
  let from = row.old_value;
  let to = row.new_value;
  switch (row.field) {
    case "status":
      from = statusLabel(from);
      to = statusLabel(to);
      break;
    case "price_status":
      from = priceStatusLabel(from);
      to = priceStatusLabel(to);
      break;
    case "unit_price_vnd":
      from = from == null ? null : formatVND(Number(from));
      to = to == null ? null : formatVND(Number(to));
      break;
    case "batch_id":
      from = from == null ? null : (ctx.batchCodes.get(from) ?? "đợt khác");
      to = to == null ? null : (ctx.batchCodes.get(to) ?? "đợt khác");
      break;
    default:
      break;
  }
  return {
    id: row.id,
    itemId: row.order_item_id,
    at: row.changed_at,
    by: row.changed_by ? (userNames.get(row.changed_by) ?? null) : null,
    title: FIELD_TITLE[row.field] ?? row.field,
    from,
    to,
    note: row.note,
  };
}

/** "dd/MM/yyyy HH:mm" theo giờ Việt Nam. */
export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Ho_Chi_Minh",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(d);
  const g = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${g("day")}/${g("month")}/${g("year")} ${g("hour")}:${g("minute")}`;
}
