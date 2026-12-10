import { formatVND } from "@/lib/format";
import type { Messages } from "@/i18n/messages";
import type { Translator } from "@/i18n/translate";
import { PRICE_STATUSES, isItemStatus } from "@/lib/order-status";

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

const FIELDS = ["status", "price_status", "unit_price_vnd", "batch_id"] as const;

function statusLabel(v: string | null, t: Translator<Messages>): string | null {
  if (v == null) return null;
  return isItemStatus(v) ? t(`itemStatus.${v}`) : v;
}

function priceStatusLabel(v: string | null, t: Translator<Messages>): string | null {
  if (v == null) return null;
  return (PRICE_STATUSES as readonly string[]).includes(v) ? t(`priceStatus.${v as (typeof PRICE_STATUSES)[number]}`) : v;
}

/** Chuyển một dòng order_item_history thành nội dung hiển thị theo ngôn ngữ của `t`. */
export function describeHistory(
  row: HistoryRow,
  ctx: HistoryContext,
  userNames: ReadonlyMap<string, string>,
  t: Translator<Messages>,
): HistoryEntry {
  let from = row.old_value;
  let to = row.new_value;
  switch (row.field) {
    case "status":
      from = statusLabel(from, t);
      to = statusLabel(to, t);
      break;
    case "price_status":
      from = priceStatusLabel(from, t);
      to = priceStatusLabel(to, t);
      break;
    case "unit_price_vnd":
      from = from == null ? null : formatVND(Number(from));
      to = to == null ? null : formatVND(Number(to));
      break;
    case "batch_id":
      from = from == null ? null : (ctx.batchCodes.get(from) ?? t("orders.history.otherBatch"));
      to = to == null ? null : (ctx.batchCodes.get(to) ?? t("orders.history.otherBatch"));
      break;
    default:
      break;
  }
  return {
    id: row.id,
    itemId: row.order_item_id,
    at: row.changed_at,
    by: row.changed_by ? (userNames.get(row.changed_by) ?? null) : null,
    title: (FIELDS as readonly string[]).includes(row.field) ? t(`orders.history.field.${row.field as (typeof FIELDS)[number]}`) : row.field,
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
