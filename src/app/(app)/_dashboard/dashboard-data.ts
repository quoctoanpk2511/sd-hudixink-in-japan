import "server-only";
import { can, type CurrentUser } from "@/lib/auth";
import { BALANCE_RULE } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { todayISO } from "../orders/_lib/order-logic";
import { loadReportItems } from "../reports/_lib/load-items";
import { monthKey, previousMonth, totals } from "../reports/_lib/profit";

export type DashboardData = {
  needsReview: number | null;
  /** Mục sắp hết / đã hết hạn sử dụng mà chưa giao. */
  expiring: number | null;
  quoteQueue: number | null;
  quoteWaiting: number | null;
  /** Số ngày của báo giá chờ lâu nhất; chỉ để theo dõi, không có hạn. */
  quoteOldestDays: number | null;
  awaitingDeposit: { count: number; shortfallVnd: number } | null;
  batches: { collecting: number; shipped: number } | null;
  receivableVnd: number | null;
  latestBatch: { code: string; name: string | null; revenueVnd: number | null; profitVnd: number | null } | null;
  /** Tháng này và tháng trước (theo ngày đặt). profit null = không có quyền hoặc chưa có mục đủ dữ liệu. */
  month: { revenue: number; prevRevenue: number; profit: number | null; prevProfit: number | null } | null;
  errors: number;
};

/** Mỗi chỉ số chỉ được truy vấn khi người dùng có quyền; null = không hiển thị. */
export async function loadDashboardData(user: CurrentUser): Promise<DashboardData> {
  const supabase = await createClient();
  let errors = 0;
  const ok = <T extends { error: unknown }>(r: T): T => {
    if (r.error) errors += 1;
    return r;
  };
  const count = async (q: PromiseLike<{ count: number | null; error: unknown }>) => ok(await q).count ?? 0;

  const canOrders = can(user, "order.read");
  const canQuote = can(user, { anyOf: ["quote.write", "quote.accept"] });
  // Cọc và công nợ tính từ giá bán: cần cả quyền xem giá bán.
  const canPay = can(user, BALANCE_RULE);
  const canBatch = can(user, "batch.write");
  const canRevenue = can(user, "report.revenue");
  const canProfit = can(user, "finance.view_profit");

  const canMonth = canRevenue && can(user, "finance.view_price");
  const thisMonth = monthKey(todayISO());
  const lastMonth = previousMonth(thisMonth);

  const head = { count: "exact", head: true } as const;

  const [needsReview, quoteQueue, quoteWaiting, quoteOldest, deposit, batches, balances, latest, monthItems, expiring] = await Promise.all([
    canOrders ? count(supabase.from("v_data_quality").select("id", head).eq("needs_review", true)) : null,
    canQuote ? count(supabase.from("v_quote_queue").select("id", head)) : null,
    canQuote ? count(supabase.from("v_quote_waiting").select("id", head)) : null,
    canQuote
      ? supabase.from("v_quote_waiting").select("days_waiting").order("days_waiting", { ascending: false }).limit(1)
      : null,
    canPay
      ? supabase
          .from("v_sales_order_summary")
          .select("deposit_required_vnd, deposit_received_vnd")
          .eq("status", "OPEN")
          .limit(1000)
      : null,
    canBatch ? supabase.from("v_batch_summary").select("status").in("status", ["COLLECTING", "SHIPPED"]) : null,
    canPay ? supabase.from("v_customer_balance").select("balance_vnd") : null,
    canRevenue || canProfit
      ? supabase
          .from("v_batch_summary")
          .select("code, name, revenue_vnd, gross_profit_vnd, line_count")
          .neq("status", "CANCELLED")
          .gt("line_count", 0)
          .order("code", { ascending: false })
          .limit(1)
      : null,
    canMonth
      ? loadReportItems(`${lastMonth}-01`).catch(() => {
          errors += 1;
          return null;
        })
      : null,
    canOrders ? count(supabase.from("v_item_expiry").select("order_item_id", head).eq("is_warning", true)) : null,
  ]);

  let awaitingDeposit: DashboardData["awaitingDeposit"] = null;
  if (deposit) {
    ok(deposit);
    const short = (deposit.data ?? [])
      .map((o) => (o.deposit_required_vnd ?? 0) - (o.deposit_received_vnd ?? 0))
      .filter((n) => n > 0);
    awaitingDeposit = { count: short.length, shortfallVnd: short.reduce((s, n) => s + n, 0) };
  }

  let batchCounts: DashboardData["batches"] = null;
  if (batches) {
    ok(batches);
    const rows = batches.data ?? [];
    batchCounts = {
      collecting: rows.filter((b) => b.status === "COLLECTING").length,
      shipped: rows.filter((b) => b.status === "SHIPPED").length,
    };
  }

  let receivableVnd: number | null = null;
  if (balances) {
    ok(balances);
    receivableVnd = (balances.data ?? []).reduce((s, r) => s + Math.max(0, r.balance_vnd ?? 0), 0);
  }

  let latestBatch: DashboardData["latestBatch"] = null;
  if (latest) {
    ok(latest);
    const b = latest.data?.[0];
    if (b) {
      latestBatch = {
        code: b.code,
        name: b.name,
        revenueVnd: canRevenue ? b.revenue_vnd : null,
        profitVnd: canProfit ? b.gross_profit_vnd : null,
      };
    }
  }

  let month: DashboardData["month"] = null;
  if (monthItems) {
    const cur = totals(monthItems.filter((i) => monthKey(i.order_date) === thisMonth));
    const prev = totals(monthItems.filter((i) => monthKey(i.order_date) === lastMonth));
    month = { revenue: cur.revenue, prevRevenue: prev.revenue, profit: cur.profit, prevProfit: prev.profit };
  }

  return {
    needsReview,
    expiring,
    quoteQueue,
    quoteWaiting,
    quoteOldestDays: quoteOldest ? (ok(quoteOldest).data?.[0]?.days_waiting ?? null) : null,
    awaitingDeposit,
    batches: batchCounts,
    receivableVnd,
    latestBatch,
    month,
    errors,
  };
}
