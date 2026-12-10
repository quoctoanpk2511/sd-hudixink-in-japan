import Link from "next/link";
import { HandCoins, Truck } from "lucide-react";
import { getT } from "@/i18n/server";
import { can, type CurrentUser } from "@/lib/auth";
import { formatVND } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/lib/supabase/database.types";
import { BALANCE_RULE } from "@/lib/permissions";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Tabs } from "@/components/ui/tabs";
import { BulkActionBar } from "@/components/data/bulk-action-bar";
import { DataList, type DataColumn } from "@/components/data/data-list";
import { Pagination } from "@/components/data/pagination";
import { parsePage } from "@/components/data/pagination-utils";
import { SearchBox } from "@/components/data/search-box";
import { ItemStatusBadge, PriceStatusBadge } from "../orders/_components/badges";
import { BULK_NAME, BulkItemActions } from "../orders/_components/bulk-item-actions";
import { first, type SearchParams } from "../orders/_components/orders-view";
import { formatQty, sanitizeSearch } from "../orders/_lib/order-logic";

type Detail = Tables<"v_order_item_details">;
const PAGE_SIZE = 50;
const FORM_ID = "bulk-deliveries";
const LINK = "inline-flex min-h-11 items-center font-semibold text-primary underline-offset-4 hover:underline lg:min-h-0";
const TABS = { pending: ["ARRIVED_VN"], done: ["DELIVERED", "COMPLETED"] } as const;

/** Giao hàng: bước sau khi chuyến hàng về Việt Nam. Chọn các mục rồi đổi sang “Đã giao”. */
export async function DeliveriesView({ user, sp }: { user: CurrentUser; sp: SearchParams }) {
  const t = await getT();
  const tab: keyof typeof TABS = first(sp.tab) === "done" ? "done" : "pending";
  const q = sanitizeSearch(first(sp.q));
  const page = parsePage(sp.page);
  const from = (page - 1) * PAGE_SIZE;
  const supabase = await createClient();

  let query = supabase
    .from("v_order_item_details")
    .select("*", { count: "exact" })
    .in("status", [...TABS[tab]])
    .order("order_date", { ascending: tab === "pending" })
    .order("so_number", { ascending: tab === "pending" })
    .order("line_no")
    .range(from, from + PAGE_SIZE - 1);
  if (q) query = query.or(`so_number.ilike.%${q}%,customer_name.ilike.%${q}%,requested_text.ilike.%${q}%,product_name.ilike.%${q}%`);
  const { data, count, error } = await query;
  if (error) throw error;
  const rows = (data ?? []) as Detail[];

  // Địa chỉ giao hàng theo đơn.
  const orderIds = [...new Set(rows.map((r) => r.sales_order_id))];
  const { data: orders, error: ordersError } = orderIds.length
    ? await supabase.from("sales_orders").select("id, customer_id, customer_addresses(address, recipient)").in("id", orderIds)
    : { data: [], error: null };
  if (ordersError) throw ordersError;
  const orderOf = new Map((orders ?? []).map((o) => [o.id, o]));
  const canCollect = can(user, BALANCE_RULE);

  const columns: DataColumn<Detail>[] = [
    {
      key: "item",
      header: t("orders.customerText"),
      primary: true,
      cell: (r) => (
        <div className="min-w-0">
          <p className="font-medium text-ink">{r.product_name ?? r.requested_text}</p>
          {r.product_name ? <p className="text-xs text-ink-muted">{r.requested_text}</p> : null}
        </div>
      ),
    },
    {
      key: "order",
      header: t("orders.items.col.order"),
      cell: (r) => (
        <div className="text-right lg:text-left">
          <Link href={`/orders/${r.sales_order_id}`} className={LINK}>
            {r.so_number}
          </Link>
          <p className="text-xs text-ink-muted">{r.customer_name}</p>
        </div>
      ),
    },
    {
      key: "address",
      header: t("orders.detail.shipTo"),
      cell: (r) => {
        const a = orderOf.get(r.sales_order_id)?.customer_addresses;
        return a ? (
          <span className="block max-w-xs whitespace-normal">
            {a.address}
            {a.recipient ? <span className="block text-xs text-ink-muted">{a.recipient}</span> : null}
          </span>
        ) : (
          <span className="text-ink-muted">{t("orders.detail.notSelected")}</span>
        );
      },
    },
    { key: "qty", header: t("orders.qtyShort"), align: "right", cell: (r) => formatQty(r.qty) },
    { key: "status", header: t("orders.items.col.status"), cell: (r) => <ItemStatusBadge status={r.status} /> },
    {
      key: "price",
      header: t("orders.detail.col.price"),
      cell: (r) => (
        <div className="text-right lg:text-left">
          <PriceStatusBadge status={r.price_status} />
          {r.line_amount_vnd != null ? <p className="mt-0.5 text-xs tabular-nums text-ink-muted">{formatVND(r.line_amount_vnd)}</p> : null}
        </div>
      ),
    },
    { key: "batch", header: t("orders.items.col.batch"), cell: (r) => r.batch_code ?? <span className="text-ink-muted">—</span> },
    ...(tab === "done" && canCollect
      ? [
          {
            key: "collect",
            header: t("nav.receivables"),
            cell: (r: Detail) => {
              const customerId = orderOf.get(r.sales_order_id)?.customer_id;
              return customerId ? (
                <Link href={`/receivables/${customerId}`} className={LINK}>
                  <HandCoins aria-hidden="true" className="mr-1.5 size-4" />
                  {t("deliveries.collect")}
                </Link>
              ) : null;
            },
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-4">
      <Tabs
        basePath="/deliveries"
        active={tab}
        params={{ q: q || undefined }}
        label={t("nav.deliveries")}
        items={[
          { value: "pending", label: t("deliveries.tabPending"), ...(tab === "pending" ? { count: count ?? 0 } : {}) },
          { value: "done", label: t("deliveries.tabDone") },
        ]}
      />
      <SearchBox
        defaultValue={q}
        placeholder={t("orders.items.searchPlaceholder")}
        label={t("orders.items.searchLabel")}
        className="sm:max-w-md"
      />
      {tab === "pending" && rows.length > 0 ? <p className="text-sm text-ink-muted">{t("deliveries.hint")}</p> : null}
      <DataList
        columns={columns}
        rows={rows}
        rowKey={(r) => r.id}
        caption={t("nav.deliveries")}
        selectable={{ name: BULK_NAME, formId: FORM_ID }}
        empty={
          <Card>
            <EmptyState
              icon={Truck}
              title={tab === "pending" ? t("deliveries.emptyTitle") : t("deliveries.emptyDoneTitle")}
              description={tab === "pending" ? t("deliveries.emptyBody") : t("deliveries.emptyDoneBody")}
            />
          </Card>
        }
      />
      <Pagination
        page={page}
        pageSize={PAGE_SIZE}
        total={count ?? 0}
        basePath="/deliveries"
        params={{ tab: tab === "pending" ? undefined : tab, q: q || undefined }}
      />
      {rows.length > 0 ? (
        <BulkActionBar name={BULK_NAME} formId={FORM_ID}>
          <BulkItemActions
            formId={FORM_ID}
            items={rows.map((r) => ({ id: r.id, status: r.status }))}
            permissions={user.permissions.filter((p) => p !== "batch.write")}
            batches={[]}
          />
        </BulkActionBar>
      ) : null}
    </div>
  );
}
