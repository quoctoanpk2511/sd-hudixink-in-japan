import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, ArrowRightLeft, FileText, History } from "lucide-react";
import { getT } from "@/i18n/server";
import type { Messages } from "@/i18n/messages";
import type { Translator } from "@/i18n/translate";
import { can, type CurrentUser } from "@/lib/auth";
import { getCostCurrency } from "@/lib/settings";
import { formatDate, formatPercent, formatVND } from "@/lib/format";
import { loadOwners, loadProfileNames } from "@/lib/owners";
import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/lib/supabase/database.types";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusBadge } from "@/components/ui/status-badge";
import { BulkActionBar } from "@/components/data/bulk-action-bar";
import { DataList, type DataColumn } from "@/components/data/data-list";
import { isGoneStatus, isStockItem } from "@/lib/order-status";
import { EXPIRY_PERMISSIONS, canTrackExpiry } from "../_lib/expiry";
import { loadExpiries } from "../_lib/load-expiry";
import { describeHistory, formatDateTime, type HistoryRow } from "../_lib/history";
import {
  ORDER_CHANNEL_CODES,
  depositRemaining,
  displayReviewReason,
  formatQty,
  groupByStatus,
  isAwaitingDeposit,
  isItemEditable,
} from "../_lib/order-logic";
import type { AddressOption, BatchOption } from "../_lib/types";
import { AddItemsDialog } from "./add-items-dialog";
import { ItemStatusBadge, OrderStatusBadge, PriceStatusBadge } from "./badges";
import { BULK_NAME, BulkItemActions } from "./bulk-item-actions";
import { CancelOrderDialog } from "./cancel-order-dialog";
import { DeleteOrderDialog } from "./delete-order-dialog";
import { DocumentFlow } from "./document-flow";
import { EditHeaderDialog } from "./edit-header-dialog";
import { EditItemDialog } from "./edit-item-dialog";
import { ExpiryBadge } from "./expiry-badge";
import { ExpiryDialog } from "./expiry-dialog";
import { loadCollectingBatches } from "./items-view";
import { RecordCostDialog } from "./record-cost-dialog";
import { ReopenPriceDialog } from "./reopen-price-dialog";

type Detail = Tables<"v_order_item_details">;
const FORM_ID = "bulk-order-items";
const HISTORY_LIMIT = 80;
// Trạng thái dòng đã có giá vốn mà chưa báo giá (khớp v_quote_queue).
const QUOTE_STATUSES = ["PURCHASED", "PACKED", "SHIPPED", "ARRIVED_VN"];

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-ink-muted">{label}</dt>
      <dd className="mt-0.5 text-sm font-medium break-words text-ink">{children}</dd>
    </div>
  );
}

type TransferLink = { orderId: string; label: string };

/**
 * Liên kết chuyển hàng tồn của các dòng trong đơn:
 * `from` = dòng nhận về (transferred_from_item_id) → dòng gốc ở đơn cũ;
 * `to` = dòng TRANSFERRED ở đơn này → dòng mới ở đơn của khách kia.
 */
async function loadTransferLinks(
  supabase: Awaited<ReturnType<typeof createClient>>,
  orderId: string,
  items: { id: string; status: string }[],
  t: Translator<Messages>,
): Promise<{ from: Map<string, TransferLink>; to: Map<string, TransferLink> }> {
  const from = new Map<string, TransferLink>();
  const to = new Map<string, TransferLink>();
  const transferredIds = items.filter((i) => i.status === "TRANSFERRED").map((i) => i.id);
  type Linked = { id: string; line_no: number; sales_order_id: string; transferred_from_item_id: string | null; sales_orders: { so_number: string } | null };
  const label = (l: Linked) =>
    t("orders.detail.itemRef", { so: l.sales_orders?.so_number ?? t("orders.detail.otherOrder"), n: l.line_no });
  const cols = "id, line_no, sales_order_id, transferred_from_item_id, sales_orders(so_number)";

  const [incomingRes, outgoingRes] = await Promise.all([
    supabase.from("order_items").select("id, transferred_from_item_id").eq("sales_order_id", orderId).not("transferred_from_item_id", "is", null),
    transferredIds.length
      ? supabase.from("order_items").select(cols).in("transferred_from_item_id", transferredIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (incomingRes.error) throw incomingRes.error;
  if (outgoingRes.error) throw outgoingRes.error;

  for (const l of (outgoingRes.data ?? []) as unknown as Linked[]) {
    if (l.transferred_from_item_id) to.set(l.transferred_from_item_id, { orderId: l.sales_order_id, label: label(l) });
  }
  const incoming = incomingRes.data ?? [];
  const sourceIds = incoming.map((i) => i.transferred_from_item_id).filter((v): v is string => !!v);
  if (sourceIds.length) {
    const { data, error } = await supabase.from("order_items").select(cols).in("id", sourceIds);
    if (error) throw error;
    const byId = new Map(((data ?? []) as unknown as Linked[]).map((l) => [l.id, l]));
    for (const i of incoming) {
      const src = i.transferred_from_item_id ? byId.get(i.transferred_from_item_id) : undefined;
      if (src) from.set(i.id, { orderId: src.sales_order_id, label: label(src) });
    }
  }
  return { from, to };
}

export async function OrderDetail({ user, orderId }: { user: CurrentUser; orderId: string }) {
  const t = await getT();
  if (!/^[0-9a-f-]{36}$/i.test(orderId)) notFound();
  const supabase = await createClient();

  const [orderRes, summaryRes, itemsRes] = await Promise.all([
    supabase.from("sales_orders").select("*").eq("id", orderId).maybeSingle(),
    supabase.from("v_sales_order_summary").select("*").eq("id", orderId).maybeSingle(),
    supabase.from("v_order_item_details").select("*").eq("sales_order_id", orderId).order("line_no"),
  ]);
  if (orderRes.error) throw orderRes.error;
  if (itemsRes.error) throw itemsRes.error;
  const order = orderRes.data;
  if (!order) notFound();
  const summary = summaryRes.data;
  const items = (itemsRes.data ?? []) as Detail[];
  const itemIds = items.map((i) => i.id);

  const canBatch = can(user, "batch.write");
  // "Ghi giá mua" nhanh: chỉ tải nhà cung cấp khi có quyền và có mục Đã xác nhận đặt.
  // Ghi giá mua ghi vào order_item_costs: cần cả quyền xem giá vốn (RLS finance.view_cost).
  const canRecordCost = can(user, "purchase.write") && can(user, "finance.view_cost") && order.status === "OPEN" && items.some((i) => i.status === "CONFIRMED");
  const [links, customerRes, addressRes, people, owners, historyRes, batches, expiries, costMode, vendors] = await Promise.all([
    loadTransferLinks(supabase, orderId, items, t),
    supabase.from("customers").select("id, code, name, phone").eq("id", order.customer_id).maybeSingle(),
    supabase
      .from("customer_addresses")
      .select("id, label, address, recipient, is_default")
      .eq("customer_id", order.customer_id)
      .order("is_default", { ascending: false }),
    loadProfileNames([order.owner_id, order.created_by]),
    can(user, "order.update") ? loadOwners() : Promise.resolve([]),
    itemIds.length > 0
      ? supabase
          .from("order_item_history")
          .select("id, order_item_id, field, old_value, new_value, note, changed_at, changed_by")
          .in("order_item_id", itemIds)
          .order("changed_at", { ascending: false })
          .order("id", { ascending: false })
          .limit(HISTORY_LIMIT)
      : Promise.resolve({ data: [] as HistoryRow[] }),
    canBatch ? loadCollectingBatches() : Promise.resolve([] as BatchOption[]),
    loadExpiries(itemIds),
    canRecordCost ? getCostCurrency() : Promise.resolve("VND" as const),
    canRecordCost
      ? supabase
          .from("vendors")
          .select("id, name")
          .eq("is_active", true)
          .order("name")
          .then((r) => r.data ?? [])
      : Promise.resolve([] as { id: string; name: string }[]),
  ]);

  const customer = customerRes.data;
  const addresses: AddressOption[] = (addressRes.data ?? []).map((a) => ({
    id: a.id,
    label: a.label,
    address: a.address,
    recipient: a.recipient,
    isDefault: a.is_default,
  }));
  const address = addresses.find((a) => a.id === order.address_id);
  const history = (historyRes.data ?? []) as HistoryRow[];

  // Tên người đổi + mã đợt cho lịch sử
  const userIds = [...new Set(history.map((h) => h.changed_by).filter((x): x is string => !!x))];
  const batchIds = [
    ...new Set(history.flatMap((h) => (h.field === "batch_id" ? [h.old_value, h.new_value] : [])).filter((x): x is string => !!x)),
  ];
  const [usersRes, batchRes] = await Promise.all([
    userIds.length ? supabase.from("profiles").select("id, full_name").in("id", userIds) : Promise.resolve({ data: [] }),
    batchIds.length ? supabase.from("batches").select("id, code").in("id", batchIds) : Promise.resolve({ data: [] }),
  ]);
  const userNames = new Map((usersRes.data ?? []).map((u) => [u.id, u.full_name]));
  const batchCodes = new Map((batchRes.data ?? []).map((b) => [b.id, b.code]));
  const lineById = new Map(items.map((i) => [i.id, i]));
  const entries = history.map((h) => describeHistory(h, { batchCodes }, userNames, t));

  const isOpen = order.status === "OPEN";
  const showCost = can(user, "finance.view_cost");
  const canEditOrder = can(user, "order.update") && isOpen;
  const canBulk =
    isOpen && ["order.update", "order.cancel", "status.jp", "status.vn", "batch.write"].some((p) => user.permissions.includes(p));
  const awaiting = isAwaitingDeposit(summary?.deposit_required_vnd, summary?.deposit_received_vnd);
  const reviewCount = items.filter((i) => i.needs_review && !isGoneStatus(i.status)).length;
  const quoteWaiting = items.filter((i) => QUOTE_STATUSES.includes(i.status) && ["NOT_PRICED", "REJECTED"].includes(i.price_status)).length;
  const canQuote = can(user, "quote.write");
  // Giá khách đã đồng ý thấp hơn giá đề xuất tính từ giá vốn thực tế: cảnh báo, admin có thể báo giá lại.
  const isThin = (r: Detail) =>
    r.price_status === "ACCEPTED" &&
    QUOTE_STATUSES.includes(r.status) &&
    r.unit_price_vnd != null &&
    r.suggested_unit_price_vnd != null &&
    r.unit_price_vnd < r.suggested_unit_price_vnd;
  const thinCount = items.filter(isThin).length;
  const canTransfer = can(user, "order.update");
  const canExpiry = can(user, { anyOf: EXPIRY_PERMISSIONS });

  const columns: DataColumn<Detail>[] = [
    { key: "no", header: "#", className: "w-10", hideOnMobile: true, cell: (r) => <span className="text-ink-muted tabular-nums">{r.line_no}</span> },
    {
      key: "text",
      header: t("orders.customerText"),
      primary: true,
      cell: (r) => (
        <div className="min-w-0">
          <p className="font-medium text-ink">
            <span className="mr-1.5 text-ink-muted tabular-nums lg:hidden">#{r.line_no}</span>
            {r.requested_text}
          </p>
          {r.product_name ? (
            <p className="text-xs text-ink-muted">
              {r.product_name}
              {r.variant_label && r.variant_label !== "Mặc định" ? ` · ${r.variant_label}` : ""}
              {r.variant_sku ? ` · ${r.variant_sku}` : ""}
            </p>
          ) : (
            <p className="text-xs text-yamabuki-ink">{t("orders.unmatchedSku")}</p>
          )}
          {r.note ? <p className="mt-0.5 text-xs text-ink-muted">{t("orders.noteLine", { note: r.note })}</p> : null}
          {links.from.get(r.id) ? (
            <p className="mt-0.5 text-xs text-ink-muted">
              {t("orders.detail.stockFrom")}{" "}
              <Link href={`/orders/${links.from.get(r.id)!.orderId}`} className="text-primary underline-offset-4 hover:underline">
                {links.from.get(r.id)!.label}
              </Link>
            </p>
          ) : null}
          {links.to.get(r.id) ? (
            <p className="mt-0.5 text-xs text-ink-muted">
              {t("orders.detail.movedTo")}{" "}
              <Link href={`/orders/${links.to.get(r.id)!.orderId}`} className="text-primary underline-offset-4 hover:underline">
                {links.to.get(r.id)!.label}
              </Link>
            </p>
          ) : null}
          {canTransfer && isStockItem(r) ? (
            <Link
              href={`/stock?item=${r.id}`}
              className="mt-1 inline-flex min-h-11 items-center gap-1.5 text-xs font-medium text-primary underline-offset-4 hover:underline lg:min-h-0"
            >
              <ArrowRightLeft aria-hidden="true" className="size-3.5" />
              {t("orders.detail.stockTransfer")}
            </Link>
          ) : null}
          {expiries.get(r.id) || (canExpiry && canTrackExpiry(r.status)) ? (
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
              {expiries.get(r.id) ? <ExpiryBadge expiry={expiries.get(r.id)!} /> : null}
              {canExpiry && canTrackExpiry(r.status) ? (
                <ExpiryDialog itemId={r.id} title={r.requested_text} current={expiries.get(r.id)?.date ?? null} />
              ) : null}
            </div>
          ) : null}
          {canRecordCost && r.status === "CONFIRMED" ? (
            <div className="mt-1">
              <RecordCostDialog itemId={r.id} title={r.requested_text} currency={costMode} vendors={vendors} />
            </div>
          ) : null}
          {r.needs_review ? (
            <p className="mt-1 inline-flex items-start gap-1.5 text-xs text-yamabuki-ink">
              <AlertTriangle aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
              <span>
                {t("term.incomplete")}
                {r.review_reason ? `: ${displayReviewReason(r.review_reason, t)}` : ""}
              </span>
            </p>
          ) : null}
        </div>
      ),
    },
    { key: "qty", header: t("orders.qtyShort"), align: "right", cell: (r) => formatQty(r.qty) },
    { key: "status", header: t("orders.items.col.status"), cell: (r) => <ItemStatusBadge status={r.status} /> },
    {
      key: "price",
      header: t("orders.detail.col.price"),
      align: "right",
      cell: (r) => (
        <div className="flex flex-col items-end gap-0.5">
          <PriceStatusBadge status={r.price_status} />
          {r.unit_price_vnd != null ? (
            <span className="text-xs text-ink-muted tabular-nums">
              {formatVND(r.unit_price_vnd)} × {formatQty(r.qty)} = <span className="font-medium text-ink">{formatVND(r.line_amount_vnd)}</span>
            </span>
          ) : null}
          {isThin(r) ? (
            <>
              <span className="inline-flex items-center gap-1 text-xs text-yamabuki-ink">
                <AlertTriangle aria-hidden="true" className="size-3.5 shrink-0" />
                {t("orders.reopen.below", { price: formatVND(r.suggested_unit_price_vnd) })}
              </span>
              {canQuote && isOpen ? <ReopenPriceDialog itemId={r.id} orderId={order.id} title={r.requested_text} /> : null}
            </>
          ) : null}
        </div>
      ),
    },
    ...(showCost
      ? [
          {
            key: "cost",
            header: t("orders.detail.col.cost"),
            align: "right" as const,
            cell: (r: Detail) => (r.unit_cost_vnd != null ? formatVND(r.unit_cost_vnd) : <span className="text-ink-muted">—</span>),
          },
        ]
      : []),
    { key: "batch", header: t("orders.items.col.batch"), cell: (r) => r.batch_code ?? <span className="text-ink-muted">—</span> },
    ...(canEditOrder
      ? [
          {
            key: "edit",
            header: t("orders.detail.col.edit"),
            align: "right" as const,
            className: "w-14",
            cell: (r: Detail) =>
              isItemEditable(r.status) ? (
                <EditItemDialog
                  item={{
                    id: r.id,
                    lineNo: r.line_no,
                    status: r.status,
                    requestedText: r.requested_text,
                    variantId: r.variant_id,
                    variantTitle: r.product_name
                      ? `${r.product_name}${r.variant_label && r.variant_label !== "Mặc định" ? ` · ${r.variant_label}` : ""}`
                      : null,
                    qty: r.qty,
                    note: r.note,
                    needsReview: r.needs_review,
                    reviewReason: r.review_reason,
                  }}
                />
              ) : null,
          },
        ]
      : []),
  ];

  const statusSummary = groupByStatus(items);
  const channelLabel = (c: string) => ((ORDER_CHANNEL_CODES as readonly string[]).includes(c) ? t(`enums.channel.${c as (typeof ORDER_CHANNEL_CODES)[number]}`) : c);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="gap-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 space-y-2">
              <h2 className="font-serif text-xl font-semibold text-ink">{order.so_number}</h2>
              <div className="flex flex-wrap items-center gap-2">
                <OrderStatusBadge status={order.status} />
                {awaiting ? <StatusBadge tone="shu" label={t("orders.detail.awaitingDeposit")} /> : null}
                {reviewCount > 0 ? <StatusBadge tone="yamabuki" label={t("orders.detail.incompleteCount", { n: reviewCount })} /> : null}
                {thinCount > 0 ? <StatusBadge tone="yamabuki" label={t("orders.reopen.count", { n: thinCount })} /> : null}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {quoteWaiting > 0 && canQuote ? (
                <Link href={`/quotes?tab=queue&order=${order.id}`} className={buttonVariants({ variant: "secondary" })}>
                  <FileText aria-hidden="true" />
                  {t("orders.detail.quoteButton", { n: quoteWaiting })}
                </Link>
              ) : null}
              {canEditOrder ? (
                <EditHeaderDialog
                  orderId={order.id}
                  addressId={order.address_id}
                  addresses={addresses}
                  channel={order.channel}
                  depositPct={order.deposit_pct}
                  note={order.note}
                  customerName={customer?.name ?? summary?.customer_name ?? ""}
                  owners={owners}
                  ownerId={order.owner_id}
                  ownerName={(order.owner_id && people.get(order.owner_id)) || null}
                />
              ) : null}
              {can(user, "order.cancel") && isOpen ? <CancelOrderDialog orderId={order.id} soNumber={order.so_number} /> : null}
              {can(user, "order.delete") && order.status === "CANCELLED" ? (
                <DeleteOrderDialog orderId={order.id} soNumber={order.so_number} />
              ) : null}
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-x-6 gap-y-4 border-t border-line pt-4 sm:grid-cols-2 lg:grid-cols-4">
            <Fact label={t("term.customer")}>
              {customer?.name ?? summary?.customer_name ?? "—"}
              {customer?.code ? <span className="block text-xs font-normal text-ink-muted">{[customer.code, customer.phone].filter(Boolean).join(" · ")}</span> : null}
            </Fact>
            <Fact label={t("orders.detail.shipTo")}>
              {address ? (
                <>
                  {address.address}
                  {address.recipient ? <span className="block text-xs font-normal text-ink-muted">{address.recipient}</span> : null}
                </>
              ) : (
                <span className="font-normal text-ink-muted">{t("orders.detail.notSelected")}</span>
              )}
            </Fact>
            <Fact label={t("orders.detail.dateChannel")}>
              {formatDate(order.order_date)} · {channelLabel(order.channel)}
            </Fact>
            <Fact label={t("orders.detail.owner")}>{(order.owner_id && people.get(order.owner_id)) || "—"}</Fact>
            <Fact label={t("orders.detail.creator")}>{(order.created_by && people.get(order.created_by)) || "—"}</Fact>
            <Fact label={t("orders.detail.depositPct")}>{formatPercent(order.deposit_pct / 100, 0)}</Fact>
            <Fact label={t("orders.detail.depositRequired")}>{formatVND(summary?.deposit_required_vnd)}</Fact>
            <Fact label={t("orders.detail.depositReceived")}>
              {formatVND(summary?.deposit_received_vnd ?? 0)}
              {awaiting ? (
                <span className="block text-xs font-normal text-shu-ink">
                  {t("orders.detail.depositMissing", {
                    amount: formatVND(depositRemaining(summary?.deposit_required_vnd, summary?.deposit_received_vnd)),
                  })}
                </span>
              ) : null}
            </Fact>
            <Fact label={t("orders.detail.quotedTotal")}>{formatVND(summary?.quoted_total_vnd)}</Fact>
            {order.note ? (
              <div className="sm:col-span-2 lg:col-span-4">
                <Fact label={t("common.note")}>{order.note}</Fact>
              </div>
            ) : null}
          </dl>
        </CardContent>
      </Card>

      <section aria-labelledby="items-title" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 id="items-title" className="font-serif text-lg font-semibold">
              {t("orders.detail.itemsTitle")} <span className="text-ink-muted tabular-nums">({items.length})</span>
            </h2>
            {statusSummary.length > 0 ? (
              <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-ink-muted">
                {statusSummary.map((s) => (
                  <span key={s.status}>
                    {t(`itemStatus.${s.status}`)}: <span className="font-medium text-ink tabular-nums">{s.count}</span>
                  </span>
                ))}
              </p>
            ) : null}
          </div>
          {canEditOrder ? <AddItemsDialog orderId={order.id} /> : null}
        </div>
        <DataList
          columns={columns}
          rows={items}
          rowKey={(r) => r.id}
          caption={t("orders.detail.caption", { so: order.so_number })}
          selectable={canBulk ? { name: BULK_NAME, formId: FORM_ID, isSelectable: (r) => r.status !== "TRANSFERRED" } : undefined}
          empty={
            <Card>
              <EmptyState title={t("orders.detail.emptyTitle")} icon={FileText} description={t("orders.detail.emptyBody")} />
            </Card>
          }
        />
      </section>

      {canBulk && items.length > 0 ? (
        <BulkActionBar name={BULK_NAME} formId={FORM_ID}>
          <BulkItemActions
            formId={FORM_ID}
            items={items.map((r) => ({ id: r.id, status: r.status }))}
            permissions={user.permissions}
            batches={batches}
          />
        </BulkActionBar>
      ) : null}

      <DocumentFlow user={user} order={order} items={items} />

      <section aria-labelledby="history-title">
        <Card>
          <CardHeader>
            <CardTitle id="history-title" className="flex items-center gap-2">
              <History aria-hidden="true" className="size-4 text-ink-muted" />
              {t("orders.history.title")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {entries.length === 0 ? (
              <p className="text-sm text-ink-muted">{t("orders.history.empty")}</p>
            ) : (
              <ol className="relative space-y-4 border-l border-line-strong pl-5">
                {entries.map((e) => {
                  const line = lineById.get(e.itemId);
                  return (
                    <li key={e.id} className="relative">
                      <span aria-hidden="true" className="absolute top-1.5 -left-[25px] size-2 rounded-full bg-shu ring-4 ring-card" />
                      <p className="text-sm">
                        <span className="font-medium text-ink">{e.title}</span>
                        <span className="text-ink-muted">
                          {" "}
                          · {t("orders.history.itemRef", { n: line?.line_no ?? "?" })}
                          {line ? ` (${line.requested_text})` : ""}
                        </span>
                      </p>
                      <p className="text-sm text-ink">
                        {e.from ?? "—"} <span aria-hidden="true">→</span>
                        <span className="sr-only">{t("orders.history.becomes")}</span> <span className="font-medium">{e.to ?? "—"}</span>
                      </p>
                      {e.note ? <p className="text-sm text-ink-muted">{t("orders.history.reasonNote", { note: e.note })}</p> : null}
                      <p className="text-xs text-ink-muted">
                        {formatDateTime(e.at)}
                        {e.by ? ` · ${e.by}` : ""}
                      </p>
                    </li>
                  );
                })}
              </ol>
            )}
            {entries.length >= HISTORY_LIMIT ? (
              <p className="mt-3 text-xs text-ink-muted">{t("orders.history.limit", { n: HISTORY_LIMIT })}</p>
            ) : null}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
