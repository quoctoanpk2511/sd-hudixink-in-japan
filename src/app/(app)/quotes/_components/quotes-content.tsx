import Link from "next/link";
import { z } from "zod";
import { ClipboardCheck, Hourglass } from "lucide-react";
import { getSessionUser } from "@/components/layout/session";
import { AccessDenied } from "@/components/layout/access-denied";
import { Alert } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Tabs } from "@/components/ui/tabs";
import { can } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { buildOrderQuoteText, groupByCustomerOrder, lineDisplayName } from "../_lib/quote-logic";
import type { QueueLine, WaitingCustomer, WaitingLine } from "../_lib/types";
import { QuoteQueueBoard } from "./quote-queue-board";
import { QuoteWaitingBoard } from "./quote-waiting-board";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export async function QuotesContent({ searchParams }: { searchParams: SearchParams }) {
  const user = await getSessionUser();
  const canQuote = can(user, "quote.write");
  const canRespond = can(user, "quote.accept");
  if (!canQuote && !canRespond) return <AccessDenied />;

  const sp = await searchParams;
  const orderParam = z.guid().safeParse(first(sp.order));
  const orderId = orderParam.success ? orderParam.data : undefined;
  const tab = first(sp.tab) === "waiting" || !canQuote ? "waiting" : "queue";

  const supabase = await createClient();
  const countOf = (view: "v_quote_queue" | "v_quote_waiting") => {
    let q = supabase.from(view).select("id", { count: "exact", head: true });
    if (orderId) q = q.eq("sales_order_id", orderId);
    return q;
  };
  const [queueCount, waitingCount] = await Promise.all([
    canQuote ? countOf("v_quote_queue") : Promise.resolve({ count: null }),
    countOf("v_quote_waiting"),
  ]);

  const tabs = [
    ...(canQuote ? [{ value: "queue", label: "Chờ báo giá", count: queueCount.count ?? 0 }] : []),
    { value: "waiting", label: "Chờ khách phản hồi", count: waitingCount.count ?? 0 },
  ];

  return (
    <div className="space-y-6">
      <Tabs items={tabs} active={tab} basePath="/quotes" params={{ order: orderId }} label="Nhóm báo giá" />
      {orderId ? (
        <Alert variant="info">
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            Đang lọc theo một đơn hàng.
            <Link
              href={`/quotes?tab=${tab}`}
              className="inline-flex min-h-11 items-center font-medium underline underline-offset-4 lg:min-h-0"
            >
              Bỏ lọc
            </Link>
            <Link
              href={`/orders/${orderId}`}
              className="inline-flex min-h-11 items-center font-medium underline underline-offset-4 lg:min-h-0"
            >
              Xem đơn
            </Link>
          </span>
        </Alert>
      ) : null}
      {tab === "queue" ? (
        <QueueTab orderId={orderId} canQuote={canQuote} />
      ) : (
        <WaitingTab orderId={orderId} canRespond={canRespond} />
      )}
    </div>
  );
}

async function QueueTab({ orderId, canQuote }: { orderId?: string; canQuote: boolean }) {
  const supabase = await createClient();
  let q = supabase.from("v_quote_queue").select("*").order("customer_name").order("so_number").order("line_no");
  if (orderId) q = q.eq("sales_order_id", orderId);
  const { data, error } = await q;
  if (error) return <Alert variant="error">Không tải được danh sách chờ báo giá.</Alert>;

  const lines: QueueLine[] = (data ?? []).map((r) => ({
    id: r.id,
    lineNo: r.line_no,
    salesOrderId: r.sales_order_id,
    soNumber: r.so_number,
    customerId: r.customer_id,
    customerName: r.customer_name ?? "Khách chưa rõ",
    name: lineDisplayName(r.product_name, r.variant_label, r.requested_text),
    qty: r.qty,
    unitCostVnd: r.unit_cost_vnd,
    estShipping: r.est_unit_shipping_vnd,
    estPacking: r.est_unit_packing_vnd,
    suggested: r.suggested_unit_price_vnd,
    previousPrice: r.unit_price_vnd,
    rejected: r.price_status === "REJECTED",
    daysSincePurchase: r.days_since_purchase,
  }));

  const empty = (
    <Card>
      <EmptyState
        icon={ClipboardCheck}
        title="Không có dòng nào chờ báo giá"
        description="Dòng hàng sẽ xuất hiện ở đây sau khi đã mua ở Nhật và có giá vốn."
      />
    </Card>
  );
  // Luôn mount board (kể cả khi rỗng) để không mất kết quả báo giá vừa tạo.
  return <QuoteQueueBoard groups={groupByCustomerOrder(lines)} canQuote={canQuote} empty={empty} />;
}

async function WaitingTab({ orderId, canRespond }: { orderId?: string; canRespond: boolean }) {
  const supabase = await createClient();
  let q = supabase
    .from("v_quote_waiting")
    .select("*")
    .order("customer_name")
    .order("so_number")
    .order("line_no");
  if (orderId) q = q.eq("sales_order_id", orderId);
  const { data, error } = await q;
  if (error) return <Alert variant="error">Không tải được danh sách chờ khách phản hồi.</Alert>;

  const lines: WaitingLine[] = (data ?? []).map((r) => ({
    id: r.id,
    lineNo: r.line_no,
    salesOrderId: r.sales_order_id,
    soNumber: r.so_number,
    customerId: r.customer_id,
    customerName: r.customer_name ?? "Khách chưa rõ",
    name: lineDisplayName(r.product_name, r.variant_label, r.requested_text),
    qty: r.qty,
    unitPrice: r.unit_price_vnd,
    daysWaiting: r.days_waiting ?? 0,
    isOverdue: r.is_overdue ?? false,
  }));


  const customers: WaitingCustomer[] = groupByCustomerOrder(lines).map((c) => ({
    customerId: c.customerId,
    customerName: c.customerName,
    orders: c.orders.map((o) => ({
      salesOrderId: o.salesOrderId,
      soNumber: o.soNumber,
      lines: o.lines,
      messageText: buildOrderQuoteText(
        c.customerName,
        o.soNumber,
        o.lines.map((l) => ({ name: l.name, qty: l.qty, unitPrice: l.unitPrice })),
      ),
    })),
  }));
  // Đơn có dòng quá hạn lên trước.
  for (const c of customers) {
    c.orders.sort((a, b) => Number(b.lines.some((l) => l.isOverdue)) - Number(a.lines.some((l) => l.isOverdue)));
  }
  customers.sort(
    (a, b) =>
      Number(b.orders.some((o) => o.lines.some((l) => l.isOverdue))) -
      Number(a.orders.some((o) => o.lines.some((l) => l.isOverdue))),
  );

  const empty = (
    <Card>
      <EmptyState
        icon={Hourglass}
        title="Không có báo giá nào đang chờ khách"
        description="Sau khi báo giá, các dòng sẽ nằm ở đây cho tới khi khách đồng ý hoặc từ chối."
      />
    </Card>
  );
  // Luôn mount board (kể cả khi rỗng) để không mất thông báo vừa ghi nhận.
  return <QuoteWaitingBoard customers={customers} canRespond={canRespond} empty={empty} />;
}
