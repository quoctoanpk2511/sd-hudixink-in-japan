import { isGoneStatus } from "@/lib/order-status";

/** Một dòng của v_order_item_details, chỉ các cột báo cáo cần. Tiền NULL = thiếu dữ liệu hoặc không có quyền. */
export type ReportItem = {
  id: string;
  order_date: string;
  variant_id: string | null;
  product_name: string | null;
  brand_name: string | null;
  batch_id: string | null;
  batch_code: string | null;
  so_number: string;
  sales_order_id: string;
  line_no: number;
  requested_text: string;
  qty: number;
  status: string;
  price_status: string;
  needs_review: boolean;
  is_complete: boolean | null;
  line_amount_vnd: number | null;
  revenue_vnd: number | null;
  total_cost_vnd: number | null;
  gross_profit_vnd: number | null;
  unit_cost_vnd: number | null;
  est_unit_shipping_vnd: number | null;
  est_unit_packing_vnd: number | null;
};

export type Totals = {
  items: number;
  qty: number;
  /** Doanh thu: các dòng khách đã đồng ý giá. */
  revenue: number;
  /** Doanh thu dự kiến: các dòng mới báo giá. */
  expected: number;
  /** Chi phí / lợi nhuận chỉ từ dòng đủ dữ liệu; null = chưa có dòng nào. */
  cost: number | null;
  profit: number | null;
  margin: number | null;
  /** Số dòng chưa đủ dữ liệu để tính lợi nhuận. */
  incomplete: number;
};

/** Dòng được tính vào báo cáo: bỏ huỷ / chuyển khách / trả hàng / khách từ chối giá (PLAN §3.10). */
export function isCountable(i: Pick<ReportItem, "status" | "price_status">): boolean {
  return !isGoneStatus(i.status) && i.status !== "RETURNED" && i.price_status !== "REJECTED";
}

export function totals(items: readonly ReportItem[]): Totals {
  const r: Totals = { items: 0, qty: 0, revenue: 0, expected: 0, cost: null, profit: null, margin: null, incomplete: 0 };
  let baseRevenue = 0;
  for (const i of items) {
    if (!isCountable(i)) continue;
    r.items += 1;
    r.qty += i.qty;
    r.revenue += i.revenue_vnd ?? 0;
    if (i.price_status === "QUOTED") r.expected += i.line_amount_vnd ?? 0;
    if (i.needs_review || !i.is_complete) r.incomplete += 1;
    if (i.is_complete && i.total_cost_vnd != null) r.cost = (r.cost ?? 0) + i.total_cost_vnd;
    if (i.is_complete && i.gross_profit_vnd != null) {
      r.profit = (r.profit ?? 0) + i.gross_profit_vnd;
      baseRevenue += i.revenue_vnd ?? 0;
    }
  }
  if (r.profit !== null && baseRevenue > 0) r.margin = r.profit / baseRevenue;
  return r;
}

export type GroupRow = Totals & { key: string; label: string };

/** Gom theo khoá; chỉ giữ nhóm còn dòng được tính. Sắp doanh thu giảm dần. */
export function groupTotals(
  items: readonly ReportItem[],
  by: (i: ReportItem) => { key: string; label: string },
): GroupRow[] {
  const groups = new Map<string, { label: string; items: ReportItem[] }>();
  for (const i of items) {
    if (!isCountable(i)) continue;
    const { key, label } = by(i);
    const g = groups.get(key);
    if (g) g.items.push(i);
    else groups.set(key, { label, items: [i] });
  }
  return [...groups]
    .map(([key, g]) => ({ key, label: g.label, ...totals(g.items) }))
    .sort((a, b) => b.revenue - a.revenue || b.qty - a.qty || a.label.localeCompare(b.label, "vi"));
}

/** "2026-12-05" -> "2026-12". */
export function monthKey(date: string): string {
  return date.slice(0, 7);
}

/** "2026-12" -> "12/2026". */
export function monthLabel(key: string): string {
  return `${key.slice(5, 7)}/${key.slice(0, 4)}`;
}

/** Tháng liền trước: "2026-01" -> "2025-12". */
export function previousMonth(key: string): string {
  const y = Number(key.slice(0, 4));
  const m = Number(key.slice(5, 7));
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
}

/** Gom theo tháng đặt hàng, mới nhất trước. */
export function monthTotals(items: readonly ReportItem[]): GroupRow[] {
  return groupTotals(items, (i) => ({ key: monthKey(i.order_date), label: monthLabel(monthKey(i.order_date)) })).sort((a, b) =>
    b.key.localeCompare(a.key),
  );
}

/** Đủ n tháng liên tiếp kết thúc ở `last`, cũ trước; tháng trống = 0 để trục thời gian không bị hẫng. */
export function lastMonths(rows: readonly GroupRow[], last: string, n = 12): { key: string; label: string; revenue: number }[] {
  const byKey = new Map(rows.map((r) => [r.key, r.revenue]));
  const out: { key: string; label: string; revenue: number }[] = [];
  let key = last;
  for (let i = 0; i < n; i += 1) {
    out.unshift({ key, label: monthLabel(key), revenue: byKey.get(key) ?? 0 });
    key = previousMonth(key);
  }
  return out;
}

export type Variance = { estimated: number; actual: number; diff: number };

/**
 * LN ước tính so với thực tế của một dòng. Cùng doanh thu và giá vốn; khác ở cước + đóng gói
 * (ước tính lúc mua so với thực tế của chuyến hàng, kể cả chi phí khác). null = thiếu dữ liệu, không ước đoán.
 */
export function itemVariance(i: ReportItem): Variance | null {
  if (!isCountable(i) || !i.is_complete) return null;
  if (
    i.gross_profit_vnd == null ||
    i.revenue_vnd == null ||
    i.unit_cost_vnd == null ||
    i.est_unit_shipping_vnd == null ||
    i.est_unit_packing_vnd == null
  ) {
    return null;
  }
  const estimated = i.revenue_vnd - i.qty * (i.unit_cost_vnd + i.est_unit_shipping_vnd + i.est_unit_packing_vnd);
  return { estimated, actual: i.gross_profit_vnd, diff: i.gross_profit_vnd - estimated };
}
