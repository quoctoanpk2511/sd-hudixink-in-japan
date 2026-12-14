import Link from "next/link";
import { Archive } from "lucide-react";
import { DataList } from "@/components/data/data-list";
import { AccessDenied } from "@/components/layout/access-denied";
import { getSessionUser } from "@/components/layout/session";
import { Alert } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusBadge } from "@/components/ui/status-badge";
import { can } from "@/lib/auth";
import { formatCost, recordCurrency, type CostCurrency } from "@/lib/cost-currency";
import { formatDate } from "@/lib/format";
import { getCostCurrency } from "@/lib/settings";
import { ITEM_STATUS_TONE, STOCK_ITEM_STATUSES, isItemStatus } from "@/lib/order-status";
import { getT } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { formatQty } from "../../orders/_lib/order-logic";
import { lineDisplayName } from "../../quotes/_lib/quote-logic";
import { heldMoneyByOrder, type OrderMoney } from "../_lib/deposit";
import { TransferButton, type StockLine } from "./transfer-button";

type Row = StockLine & {
  salesOrderId: string;
  lineNo: number;
  status: string;
  batchCode: string | null;
  rejectedAt: string | null;
  unitCostJpy: number | null;
  costCurrency: CostCurrency;
};

function first(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

/** Hàng tồn: khách từ chối báo giá, hàng đã mua (PLAN §3.8). Chuyển được sang đơn của khách khác. */
export async function StockContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await getSessionUser();
  if (!can(user, "order.read")) return <AccessDenied />;
  const t = await getT();
  const canTransfer = can(user, "order.update");
  const canCost = can(user, "finance.view_cost");
  const sp = await searchParams;
  const focusItem = first(sp.item);
  const movedOrder = first(sp.moved);
  const movedSo = first(sp.so);

  const supabase = await createClient();
  const mode = await getCostCurrency();
  const { data, error } = await supabase
    .from("v_order_item_details")
    .select(
      "id, sales_order_id, so_number, line_no, customer_id, customer_name, requested_text, product_name, variant_label, qty, status, batch_id, batch_code, accepted_at, unit_cost_jpy, cost_currency",
    )
    .eq("price_status", "REJECTED")
    .in("status", [...STOCK_ITEM_STATUSES])
    .order("accepted_at", { ascending: true, nullsFirst: true })
    .order("so_number")
    .order("line_no")
    .limit(500);
  if (error) return <Alert variant="error">{t("stock.loadError")}</Alert>;

  // Đợt đã đóng sổ: RPC không cho chuyển (dòng mới sẽ không báo giá được) — ẩn nút chuyển.
  const batchIds = [...new Set((data ?? []).map((r) => r.batch_id).filter((v): v is string => !!v))];
  const closedBatches = new Set<string>();
  if (batchIds.length > 0) {
    const { data: batches } = await supabase.from("batches").select("id, status").in("id", batchIds);
    for (const b of batches ?? []) if (b.status === "CLOSED") closedBatches.add(b.id);
  }

  // Tiền khách đã trả còn nằm trên đơn cũ: cảnh báo trong hộp thoại chuyển (RLS: payment.read).
  const orderIds = [...new Set((data ?? []).map((r) => r.sales_order_id).filter((v): v is string => !!v))];
  let money = new Map<string, OrderMoney>();
  if (canTransfer && can(user, "payment.read") && orderIds.length > 0) {
    const [alloc, lines] = await Promise.all([
      supabase
        .from("payment_allocations")
        .select("sales_order_id, amount_vnd, payments!inner(kind, status)")
        .in("sales_order_id", orderIds)
        .eq("payments.status", "POSTED"),
      supabase.from("order_items").select("sales_order_id, status").in("sales_order_id", orderIds),
    ]);
    // Không đọc được thì vẫn cho chuyển hàng, nhưng không được im lặng: báo lỗi chung của trang.
    if (alloc.error || lines.error) return <Alert variant="error">{t("stock.loadError")}</Alert>;
    money = heldMoneyByOrder(
      (alloc.data ?? []).map((a) => ({
        salesOrderId: a.sales_order_id,
        amountVnd: Number(a.amount_vnd),
        kind: (a.payments as unknown as { kind: string }).kind,
      })),
      (lines.data ?? []).map((l) => ({ salesOrderId: l.sales_order_id, status: l.status })),
    );
  }

  const rows: Row[] = (data ?? []).map((r) => ({
    id: r.id!,
    locked: r.batch_id ? closedBatches.has(r.batch_id) : false,
    money: money.get(r.sales_order_id!) ?? null,
    salesOrderId: r.sales_order_id!,
    soNumber: r.so_number ?? "",
    lineNo: r.line_no ?? 0,
    customerId: r.customer_id ?? "",
    customerName: r.customer_name ?? "—",
    name: lineDisplayName(r.product_name, r.variant_label, r.requested_text),
    qty: r.qty ?? 0,
    status: r.status ?? "",
    batchCode: r.batch_code ?? null,
    rejectedAt: r.accepted_at ?? null,
    unitCostJpy: canCost ? (r.unit_cost_jpy ?? null) : null,
    costCurrency: recordCurrency(r.cost_currency, mode),
  }));

  const movedLink = movedOrder && /^[0-9a-f-]{36}$/i.test(movedOrder);
  const moved = movedOrder ? (
    <Alert variant="success">
      {t("stock.movedNotice")}
      {movedLink ? (
        <>
          {" "}
          <Link href={`/orders/${movedOrder}`} className="font-medium underline underline-offset-4">
            {movedSo ? t("stock.movedLink", { so: movedSo }) : t("stock.movedLinkNew")}
          </Link>
        </>
      ) : null}
    </Alert>
  ) : null;

  if (rows.length === 0) {
    return (
      <div className="space-y-4">
        {moved}
        <Card>
          <EmptyState
            icon={Archive}
            title={t("stock.emptyTitle")}
            description={t("stock.emptyBody")}
          />
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {moved}
      <DataList
        caption={t("stock.caption")}
        rows={rows}
        rowKey={(r) => r.id}
        columns={[
          { key: "name", header: t("stock.col.material"), primary: true, cell: (r) => r.name },
          {
            key: "order",
            header: t("stock.col.oldOrder"),
            cell: (r) => (
              <Link
                href={`/orders/${r.salesOrderId}`}
                className="inline-flex min-h-11 items-center text-primary tabular-nums underline-offset-4 hover:underline lg:min-h-0"
              >
                {t("stock.orderItem", { so: r.soNumber, n: r.lineNo })}
              </Link>
            ),
          },
          { key: "cust", header: t("stock.col.rejectedBy"), cell: (r) => r.customerName },
          { key: "qty", header: t("stock.col.qty"), align: "right", cell: (r) => <span className="tabular-nums">{formatQty(r.qty)}</span> },
          {
            key: "status",
            header: t("stock.col.status"),
            cell: (r) =>
              isItemStatus(r.status) ? (
                <StatusBadge tone={ITEM_STATUS_TONE[r.status]} label={t(`itemStatus.${r.status}`)} />
              ) : (
                r.status
              ),
          },
          { key: "batch", header: t("stock.col.shipment"), cell: (r) => r.batchCode ?? "—" },
          { key: "since", header: t("stock.col.rejectedOn"), cell: (r) => (r.rejectedAt ? formatDate(r.rejectedAt) : "—") },
          ...(canCost
            ? [
                {
                  key: "cost",
                  header: t("stock.col.unitCost"),
                  align: "right" as const,
                  cell: (r: Row) => (r.unitCostJpy == null ? "—" : formatCost(r.unitCostJpy, r.costCurrency)),
                },
              ]
            : []),
          ...(canTransfer
            ? [
                {
                  key: "act",
                  header: "",
                  align: "right" as const,
                  cell: (r: Row) => <TransferButton line={r} defaultOpen={focusItem === r.id} />,
                },
              ]
            : []),
        ]}
      />
    </div>
  );
}
