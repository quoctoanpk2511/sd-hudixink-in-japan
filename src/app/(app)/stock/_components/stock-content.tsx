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
import { formatDate, formatJPY } from "@/lib/format";
import { ITEM_STATUS_LABEL, ITEM_STATUS_TONE, STOCK_ITEM_STATUSES, isItemStatus } from "@/lib/order-status";
import { createClient } from "@/lib/supabase/server";
import { formatQty } from "../../orders/_lib/order-logic";
import { lineDisplayName } from "../../quotes/_lib/quote-logic";
import { TransferButton, type StockLine } from "./transfer-button";

type Row = StockLine & {
  salesOrderId: string;
  lineNo: number;
  status: string;
  batchCode: string | null;
  rejectedAt: string | null;
  unitCostJpy: number | null;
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
  const canTransfer = can(user, "order.update");
  const canCost = can(user, "finance.view_cost");
  const sp = await searchParams;
  const focusItem = first(sp.item);
  const movedOrder = first(sp.moved);
  const movedSo = first(sp.so);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("v_order_item_details")
    .select(
      "id, sales_order_id, so_number, line_no, customer_id, customer_name, requested_text, product_name, variant_label, qty, status, batch_id, batch_code, accepted_at, unit_cost_jpy",
    )
    .eq("price_status", "REJECTED")
    .in("status", [...STOCK_ITEM_STATUSES])
    .order("accepted_at", { ascending: true, nullsFirst: true })
    .order("so_number")
    .order("line_no")
    .limit(500);
  if (error) return <Alert variant="error">Không tải được danh sách hàng tồn.</Alert>;

  // Đợt đã đóng sổ: RPC không cho chuyển (dòng mới sẽ không báo giá được) — ẩn nút chuyển.
  const batchIds = [...new Set((data ?? []).map((r) => r.batch_id).filter((v): v is string => !!v))];
  const closedBatches = new Set<string>();
  if (batchIds.length > 0) {
    const { data: batches } = await supabase.from("batches").select("id, status").in("id", batchIds);
    for (const b of batches ?? []) if (b.status === "CLOSED") closedBatches.add(b.id);
  }

  const rows: Row[] = (data ?? []).map((r) => ({
    id: r.id!,
    locked: r.batch_id ? closedBatches.has(r.batch_id) : false,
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
  }));

  const movedLink = movedOrder && /^[0-9a-f-]{36}$/i.test(movedOrder);
  const moved = movedOrder ? (
    <Alert variant="success">
      Đã chuyển hàng
      {movedLink ? (
        <>
          {" "}sang{" "}
          <Link href={`/orders/${movedOrder}`} className="font-medium underline underline-offset-4">
            {movedSo || "đơn mới"}
          </Link>
        </>
      ) : null}
      . Dòng mới đang chờ báo giá.
    </Alert>
  ) : null;

  if (rows.length === 0) {
    return (
      <div className="space-y-4">
        {moved}
        <Card>
          <EmptyState
            icon={Archive}
            title="Không có hàng tồn"
            description="Khi khách từ chối báo giá món đã mua, món đó hiện ở đây để chuyển cho khách khác."
          />
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {moved}
      <DataList
        caption="Danh sách hàng tồn"
        rows={rows}
        rowKey={(r) => r.id}
        columns={[
          { key: "name", header: "Sản phẩm", primary: true, cell: (r) => r.name },
          {
            key: "order",
            header: "Đơn cũ",
            cell: (r) => (
              <Link
                href={`/orders/${r.salesOrderId}`}
                className="inline-flex min-h-11 items-center text-primary tabular-nums underline-offset-4 hover:underline lg:min-h-0"
              >
                {r.soNumber} · dòng {r.lineNo}
              </Link>
            ),
          },
          { key: "cust", header: "Khách đã từ chối", cell: (r) => r.customerName },
          { key: "qty", header: "SL tồn", align: "right", cell: (r) => <span className="tabular-nums">{formatQty(r.qty)}</span> },
          {
            key: "status",
            header: "Hàng đang ở",
            cell: (r) =>
              isItemStatus(r.status) ? (
                <StatusBadge tone={ITEM_STATUS_TONE[r.status]} label={ITEM_STATUS_LABEL[r.status]} />
              ) : (
                r.status
              ),
          },
          { key: "batch", header: "Đợt", cell: (r) => r.batchCode ?? "—" },
          { key: "since", header: "Từ chối ngày", cell: (r) => (r.rejectedAt ? formatDate(r.rejectedAt) : "—") },
          ...(canCost
            ? [
                {
                  key: "cost",
                  header: "Giá vốn/đv",
                  align: "right" as const,
                  cell: (r: Row) => (r.unitCostJpy == null ? "—" : formatJPY(r.unitCostJpy)),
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
