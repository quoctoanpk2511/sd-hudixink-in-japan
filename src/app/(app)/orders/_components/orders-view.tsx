import Link from "next/link";
import { FileX2, Plus } from "lucide-react";
import { getT } from "@/i18n/server";
import { can, type CurrentUser } from "@/lib/auth";
import { formatDate, formatVND } from "@/lib/format";
import { loadProfileNames } from "@/lib/owners";
import { createClient } from "@/lib/supabase/server";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusBadge } from "@/components/ui/status-badge";
import { Tabs } from "@/components/ui/tabs";
import { DataList, type DataColumn } from "@/components/data/data-list";
import { FilterChips } from "@/components/data/filter-chips";
import { Pagination } from "@/components/data/pagination";
import { parsePage } from "@/components/data/pagination-utils";
import { SearchBox } from "@/components/data/search-box";
import type { Tables } from "@/lib/supabase/database.types";
import { ORDER_STATUSES, isAwaitingDeposit, sanitizeSearch } from "../_lib/order-logic";
import { OrderStatusBadge } from "./badges";
import { BoardView } from "./board-view";
import { ItemsView } from "./items-view";

type Summary = Tables<"v_sales_order_summary">;
export type SearchParams = Record<string, string | string[] | undefined>;

export const PAGE_SIZE = 20;

export function first(v: string | string[] | undefined): string | undefined {
  const s = Array.isArray(v) ? v[0] : v;
  return s && s.trim() ? s : undefined;
}

export async function OrdersView({ user, sp }: { user: CurrentUser; sp: SearchParams }) {
  const t = await getT();
  const requested = first(sp.tab);
  const tab = requested === "items" || requested === "board" ? requested : "orders";
  const params = {
    tab: tab === "orders" ? undefined : tab,
    q: first(sp.q),
    status: first(sp.status),
    price: first(sp.price),
    review: first(sp.review),
    batch: first(sp.batch),
    expiry: first(sp.expiry),
  };
  // Giữ query của tab hiện tại khi đổi tab thì bỏ các bộ lọc riêng tab.
  const tabParams = { q: params.q };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs
          basePath="/orders"
          active={tab}
          params={tabParams}
          label={t("orders.list.viewLabel")}
          items={[
            { value: "orders", label: t("nav.orders") },
            { value: "items", label: t("term.items") },
            { value: "board", label: t("orders.board.tab") },
          ]}
          className="sm:flex-1"
        />
        {can(user, "order.create") ? (
          <Link href="/orders/new" className={buttonVariants({ className: "hidden lg:inline-flex" })}>
            <Plus aria-hidden="true" />
            {t("orders.list.create")}
          </Link>
        ) : null}
      </div>

      {tab === "orders" ? (
        <OrdersTable user={user} params={params} page={parsePage(sp.page)} />
      ) : tab === "items" ? (
        <ItemsView user={user} params={params} page={parsePage(sp.page)} />
      ) : (
        <BoardView user={user} q={params.q} />
      )}

      {tab === "orders" && can(user, "order.create") ? (
        <Link
          href="/orders/new"
          aria-label={t("orders.list.createAria")}
          className="fixed right-4 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-20 inline-flex size-14 items-center justify-center rounded-full bg-shu text-shu-fg shadow-pop transition-colors hover:bg-shu-hover lg:hidden"
        >
          <Plus aria-hidden="true" className="size-6" />
        </Link>
      ) : null}
    </div>
  );
}

type ListParams = { tab?: string; q?: string; status?: string; price?: string; review?: string; batch?: string; expiry?: string };

async function OrdersTable({ user, params, page }: { user: CurrentUser; params: ListParams; page: number }) {
  const t = await getT();
  const supabase = await createClient();
  const from = (page - 1) * PAGE_SIZE;
  let query = supabase
    .from("v_sales_order_summary")
    .select("*", { count: "exact" })
    .order("order_date", { ascending: false })
    .order("so_number", { ascending: false })
    .range(from, from + PAGE_SIZE - 1);
  const q = sanitizeSearch(params.q);
  if (q) query = query.or(`so_number.ilike.%${q}%,customer_name.ilike.%${q}%`);
  if (params.status && (ORDER_STATUSES as readonly string[]).includes(params.status)) query = query.eq("status", params.status);

  const { data, count, error } = await query;
  if (error) throw error;
  const rows = (data ?? []) as Summary[];
  const total = count ?? 0;

  // Người phụ trách: view tổng hợp không có cột này nên đọc thêm theo các đơn trong trang.
  const ids = rows.map((r) => r.id).filter((x): x is string => !!x);
  const { data: ownerRows } = ids.length
    ? await supabase.from("sales_orders").select("id, owner_id").in("id", ids)
    : { data: [] };
  const names = await loadProfileNames((ownerRows ?? []).map((r) => r.owner_id));
  const ownerOf = new Map((ownerRows ?? []).map((r) => [r.id, (r.owner_id && names.get(r.owner_id)) || "—"]));

  const columns: DataColumn<Summary>[] = [
    {
      key: "so",
      header: t("orders.list.col.number"),
      primary: true,
      cell: (r) => (
        <Link
          href={`/orders/${r.id}`}
          className="inline-flex min-h-11 items-center font-semibold text-primary underline-offset-4 hover:underline lg:min-h-0"
        >
          {r.so_number}
        </Link>
      ),
    },
    { key: "customer", header: t("term.customer"), cell: (r) => r.customer_name },
    { key: "date", header: t("orders.list.col.orderDate"), cell: (r) => formatDate(r.order_date) },
    { key: "owner", header: t("orders.detail.owner"), cell: (r) => ownerOf.get(r.id ?? "") ?? "—" },
    {
      key: "lines",
      header: t("orders.list.col.items"),
      cell: (r) => (
        <span className="inline-flex flex-wrap items-center justify-end gap-2">
          <span className="tabular-nums">{r.line_count ?? 0}</span>
          {(r.needs_review_count ?? 0) > 0 ? <StatusBadge tone="yamabuki" label={t("orders.list.incompleteCount", { n: r.needs_review_count ?? 0 })} /> : null}
        </span>
      ),
    },
    { key: "total", header: t("orders.list.col.quoted"), align: "right", cell: (r) => formatVND(r.quoted_total_vnd) },
    {
      key: "deposit",
      header: t("orders.list.col.deposit"),
      cell: (r) =>
        isAwaitingDeposit(r.deposit_required_vnd, r.deposit_received_vnd) ? (
          <StatusBadge tone="shu" label={t("orders.list.awaitingDeposit")} />
        ) : (r.deposit_required_vnd ?? 0) > 0 ? (
          <StatusBadge tone="matcha" label={t("orders.list.depositPaid")} />
        ) : (
          <span className="text-ink-muted">—</span>
        ),
    },
    { key: "status", header: t("orders.list.col.status"), cell: (r) => <OrderStatusBadge status={r.status} /> },
  ];

  return (
    <>
      <div className="flex flex-col gap-3">
        <SearchBox defaultValue={params.q ?? ""} placeholder={t("orders.list.searchPlaceholder")} label={t("orders.list.searchLabel")} />
        <FilterChips
          basePath="/orders"
          params={params}
          paramName="status"
          label={t("orders.list.filterStatus")}
          active={params.status}
          options={ORDER_STATUSES.map((value) => ({ value, label: t(`enums.orderStatus.${value}`) }))}
        />
      </div>
      <DataList
        columns={columns}
        rows={rows}
        rowKey={(r) => r.id}
        caption={t("orders.list.caption")}
        empty={
          <Card>
            <EmptyState
              icon={FileX2}
              title={params.q || params.status ? t("orders.list.emptyFilteredTitle") : t("orders.list.emptyTitle")}
              description={params.q || params.status ? t("orders.list.emptyFilteredBody") : t("orders.list.emptyBody")}
              action={
                can(user, "order.create") && !params.q && !params.status ? (
                  <Link href="/orders/new" className={buttonVariants()}>
                    <Plus aria-hidden="true" />
                    {t("orders.list.create")}
                  </Link>
                ) : undefined
              }
            />
          </Card>
        }
      />
      <Pagination page={page} pageSize={PAGE_SIZE} total={total} basePath="/orders" params={params} />
    </>
  );
}
