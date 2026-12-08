import Link from "next/link";
import { FileX2, Plus } from "lucide-react";
import { can, type CurrentUser } from "@/lib/auth";
import { formatDate, formatVND } from "@/lib/format";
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
import { ORDER_STATUS_LABEL, isAwaitingDeposit, sanitizeSearch } from "../_lib/order-logic";
import { OrderStatusBadge } from "./badges";
import { ItemsView } from "./items-view";

type Summary = Tables<"v_sales_order_summary">;
export type SearchParams = Record<string, string | string[] | undefined>;

export const PAGE_SIZE = 20;

export function first(v: string | string[] | undefined): string | undefined {
  const s = Array.isArray(v) ? v[0] : v;
  return s && s.trim() ? s : undefined;
}

export async function OrdersView({ user, sp }: { user: CurrentUser; sp: SearchParams }) {
  const tab = first(sp.tab) === "items" ? "items" : "orders";
  const params = {
    tab: tab === "items" ? "items" : undefined,
    q: first(sp.q),
    status: first(sp.status),
    price: first(sp.price),
    review: first(sp.review),
    batch: first(sp.batch),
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
          label="Chế độ xem"
          items={[
            { value: "orders", label: "Đơn hàng" },
            { value: "items", label: "Dòng hàng" },
          ]}
          className="sm:flex-1"
        />
        {can(user, "order.create") ? (
          <Link href="/orders/new" className={buttonVariants({ className: "hidden lg:inline-flex" })}>
            <Plus aria-hidden="true" />
            Tạo đơn
          </Link>
        ) : null}
      </div>

      {tab === "orders" ? <OrdersTable user={user} params={params} page={parsePage(sp.page)} /> : <ItemsView user={user} params={params} page={parsePage(sp.page)} />}

      {tab === "orders" && can(user, "order.create") ? (
        <Link
          href="/orders/new"
          aria-label="Tạo đơn mới"
          className="fixed right-4 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-20 inline-flex size-14 items-center justify-center rounded-full bg-shu text-shu-fg shadow-pop transition-colors hover:bg-shu-hover lg:hidden"
        >
          <Plus aria-hidden="true" className="size-6" />
        </Link>
      ) : null}
    </div>
  );
}

type ListParams = { tab?: string; q?: string; status?: string; price?: string; review?: string; batch?: string };

async function OrdersTable({ user, params, page }: { user: CurrentUser; params: ListParams; page: number }) {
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
  if (params.status && params.status in ORDER_STATUS_LABEL) query = query.eq("status", params.status);

  const { data, count, error } = await query;
  if (error) throw error;
  const rows = (data ?? []) as Summary[];
  const total = count ?? 0;

  const columns: DataColumn<Summary>[] = [
    {
      key: "so",
      header: "Số đơn",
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
    { key: "customer", header: "Khách hàng", cell: (r) => r.customer_name },
    { key: "date", header: "Ngày đặt", cell: (r) => formatDate(r.order_date) },
    {
      key: "lines",
      header: "Dòng hàng",
      cell: (r) => (
        <span className="inline-flex flex-wrap items-center justify-end gap-2">
          <span className="tabular-nums">{r.line_count ?? 0}</span>
          {(r.needs_review_count ?? 0) > 0 ? <StatusBadge tone="yamabuki" label={`${r.needs_review_count} cần xác nhận`} /> : null}
        </span>
      ),
    },
    { key: "total", header: "Giá đã báo", align: "right", cell: (r) => formatVND(r.quoted_total_vnd) },
    {
      key: "deposit",
      header: "Cọc",
      cell: (r) =>
        isAwaitingDeposit(r.deposit_required_vnd, r.deposit_received_vnd) ? (
          <StatusBadge tone="shu" label="Chờ cọc" />
        ) : (r.deposit_required_vnd ?? 0) > 0 ? (
          <StatusBadge tone="matcha" label="Đủ cọc" />
        ) : (
          <span className="text-ink-muted">—</span>
        ),
    },
    { key: "status", header: "Trạng thái", cell: (r) => <OrderStatusBadge status={r.status} /> },
  ];

  return (
    <>
      <div className="flex flex-col gap-3">
        <SearchBox defaultValue={params.q ?? ""} placeholder="Tìm theo số đơn hoặc tên khách…" label="Tìm đơn hàng" />
        <FilterChips
          basePath="/orders"
          params={params}
          paramName="status"
          label="Lọc theo trạng thái đơn"
          active={params.status}
          options={Object.entries(ORDER_STATUS_LABEL).map(([value, label]) => ({ value, label }))}
        />
      </div>
      <DataList
        columns={columns}
        rows={rows}
        rowKey={(r) => r.id}
        caption="Danh sách đơn hàng"
        empty={
          <Card>
            <EmptyState
              icon={FileX2}
              title={params.q || params.status ? "Không có đơn nào khớp bộ lọc" : "Chưa có đơn hàng"}
              description={params.q || params.status ? "Thử đổi từ khoá hoặc bỏ bộ lọc." : "Tạo đơn đầu tiên cho khách để bắt đầu theo dõi."}
              action={
                can(user, "order.create") && !params.q && !params.status ? (
                  <Link href="/orders/new" className={buttonVariants()}>
                    <Plus aria-hidden="true" />
                    Tạo đơn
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
