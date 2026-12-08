import "server-only";
import { can, type CurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type DashboardData = {
  needsReview: number | null;
  quoteQueue: number | null;
  quoteWaiting: number | null;
  quoteOverdue: number | null;
  awaitingDeposit: { count: number; shortfallVnd: number } | null;
  batches: { collecting: number; shipped: number } | null;
  receivableVnd: number | null;
  latestBatch: { code: string; name: string | null; revenueVnd: number | null; profitVnd: number | null } | null;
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
  const canPay = can(user, "payment.read");
  const canBatch = can(user, "batch.write");
  const canRevenue = can(user, "report.revenue");
  const canProfit = can(user, "finance.view_profit");

  const head = { count: "exact", head: true } as const;

  const [needsReview, quoteQueue, quoteWaiting, quoteOverdue, deposit, batches, balances, latest] = await Promise.all([
    canOrders ? count(supabase.from("v_data_quality").select("id", head).eq("needs_review", true)) : null,
    canQuote ? count(supabase.from("v_quote_queue").select("id", head)) : null,
    canQuote ? count(supabase.from("v_quote_waiting").select("id", head)) : null,
    canQuote ? count(supabase.from("v_quote_waiting").select("id", head).eq("is_overdue", true)) : null,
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

  return {
    needsReview,
    quoteQueue,
    quoteWaiting,
    quoteOverdue,
    awaitingDeposit,
    batches: batchCounts,
    receivableVnd,
    latestBatch,
    errors,
  };
}
