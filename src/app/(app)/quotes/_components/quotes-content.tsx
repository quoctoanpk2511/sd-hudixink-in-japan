import Link from "next/link";
import { z } from "zod";
import { ClipboardCheck, Hourglass } from "lucide-react";
import { getSessionUser } from "@/components/layout/session";
import { AccessDenied } from "@/components/layout/access-denied";
import { getT } from "@/i18n/server";
import { Alert } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Tabs } from "@/components/ui/tabs";
import { parsePage } from "@/components/data/pagination-utils";
import { can } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { buildOrderQuoteText, groupByCustomerOrder, lineDisplayName, sortWaitingOldestFirst } from "../_lib/quote-logic";
import type { QueueLine, WaitingCustomer, WaitingLine } from "../_lib/types";
import { QuotationList } from "./quotation-list";
import { QuoteQueueBoard } from "./quote-queue-board";
import { QuoteWaitingBoard } from "./quote-waiting-board";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export async function QuotesContent({ searchParams }: { searchParams: SearchParams }) {
  const t = await getT();
  const user = await getSessionUser();
  const canQuote = can(user, "quote.write");
  const canRespond = can(user, "quote.accept");
  if (!canQuote && !canRespond) return <AccessDenied />;

  const sp = await searchParams;
  const orderParam = z.guid().safeParse(first(sp.order));
  const orderId = orderParam.success ? orderParam.data : undefined;
  const canList = can(user, "order.read");
  const requested = first(sp.tab);
  // Mặc định là danh sách báo giá; link cũ /quotes?order=… vẫn vào thẳng "Chờ chốt giá".
  const tab =
    requested === "waiting" ? "waiting"
    : canQuote && (requested === "queue" || orderId || !canList) ? "queue"
    : canList ? "list"
    : "waiting";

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
    ...(canList ? [{ value: "list", label: t("quotes.tabList") }] : []),
    ...(canQuote ? [{ value: "queue", label: t("quotes.tabQueue"), count: queueCount.count ?? 0 }] : []),
    { value: "waiting", label: t("quotes.tabWaiting"), count: waitingCount.count ?? 0 },
  ];

  return (
    <div className="space-y-6">
      <Tabs items={tabs} active={tab} basePath="/quotes" params={{ order: orderId }} label={t("quotes.tabsLabel")} />
      {orderId ? (
        <Alert variant="info">
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {t("quotes.filteredByOrder")}
            <Link
              href={`/quotes?tab=${tab}`}
              className="inline-flex min-h-11 items-center font-medium underline underline-offset-4 lg:min-h-0"
            >
              {t("quotes.clearFilter")}
            </Link>
            <Link
              href={`/orders/${orderId}`}
              className="inline-flex min-h-11 items-center font-medium underline underline-offset-4 lg:min-h-0"
            >
              {t("quotes.viewOrder")}
            </Link>
          </span>
        </Alert>
      ) : null}
      {tab === "list" ? (
        <QuotationList
          params={{ q: first(sp.q) || undefined, status: first(sp.status) || undefined }}
          page={parsePage(sp.page)}
          canCreate={canQuote}
        />
      ) : tab === "queue" ? (
        <QueueTab orderId={orderId} canQuote={canQuote} />
      ) : (
        <WaitingTab orderId={orderId} canRespond={canRespond} />
      )}
    </div>
  );
}

async function QueueTab({ orderId, canQuote }: { orderId?: string; canQuote: boolean }) {
  const t = await getT();
  const supabase = await createClient();
  let q = supabase.from("v_quote_queue").select("*").order("customer_name").order("so_number").order("line_no");
  if (orderId) q = q.eq("sales_order_id", orderId);
  const { data, error } = await q;
  if (error) return <Alert variant="error">{t("quotes.loadQueueFailed")}</Alert>;

  const lines: QueueLine[] = (data ?? []).map((r) => ({
    id: r.id,
    lineNo: r.line_no,
    salesOrderId: r.sales_order_id,
    soNumber: r.so_number,
    customerId: r.customer_id,
    customerName: r.customer_name ?? t("quotes.unknownCustomer"),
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
        title={t("quotes.queue.emptyTitle")}
        description={t("quotes.queue.emptyBody")}
      />
    </Card>
  );
  // Luôn mount board (kể cả khi rỗng) để không mất kết quả báo giá vừa tạo.
  return <QuoteQueueBoard groups={groupByCustomerOrder(lines)} canQuote={canQuote} empty={empty} />;
}

async function WaitingTab({ orderId, canRespond }: { orderId?: string; canRespond: boolean }) {
  const t = await getT();
  const supabase = await createClient();
  let q = supabase
    .from("v_quote_waiting")
    .select("*")
    .order("customer_name")
    .order("so_number")
    .order("line_no");
  if (orderId) q = q.eq("sales_order_id", orderId);
  const { data, error } = await q;
  if (error) return <Alert variant="error">{t("quotes.loadWaitingFailed")}</Alert>;

  const lines: WaitingLine[] = (data ?? []).map((r) => ({
    id: r.id,
    lineNo: r.line_no,
    salesOrderId: r.sales_order_id,
    soNumber: r.so_number,
    customerId: r.customer_id,
    customerName: r.customer_name ?? t("quotes.unknownCustomer"),
    name: lineDisplayName(r.product_name, r.variant_label, r.requested_text),
    qty: r.qty,
    unitPrice: r.unit_price_vnd,
    daysWaiting: r.days_waiting ?? 0,
  }));


  const customers: WaitingCustomer[] = groupByCustomerOrder(lines).map((c) => ({
    customerId: c.customerId,
    customerName: c.customerName,
    orders: c.orders.map((o) => ({
      salesOrderId: o.salesOrderId,
      soNumber: o.soNumber,
      lines: o.lines,
      // Tin gửi cho khách luôn bằng tiếng Việt: khách chưa rõ tên thì xưng "Quý khách".
      messageText: buildOrderQuoteText(
        c.customerName === t("quotes.unknownCustomer") ? "Quý khách" : c.customerName,
        o.soNumber,
        o.lines.map((l) => ({ name: l.name, qty: l.qty, unitPrice: l.unitPrice })),
      ),
    })),
  }));
  // Báo giá lâu nhất lên trước (chỉ để admin theo dõi, không có hạn).
  sortWaitingOldestFirst(customers);

  const empty = (
    <Card>
      <EmptyState
        icon={Hourglass}
        title={t("quotes.waiting.emptyTitle")}
        description={t("quotes.waiting.emptyBody")}
      />
    </Card>
  );
  // Luôn mount board (kể cả khi rỗng) để không mất thông báo vừa ghi nhận.
  return <QuoteWaitingBoard customers={customers} canRespond={canRespond} empty={empty} />;
}
