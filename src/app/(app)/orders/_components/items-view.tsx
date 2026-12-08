import Link from "next/link";
import { ListX } from "lucide-react";
import { can, type CurrentUser } from "@/lib/auth";
import { formatVND } from "@/lib/format";
import { ITEM_STATUSES, ITEM_STATUS_LABEL, PRICE_STATUSES, PRICE_STATUS_LABEL } from "@/lib/order-status";
import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/lib/supabase/database.types";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusBadge } from "@/components/ui/status-badge";
import { BulkActionBar } from "@/components/data/bulk-action-bar";
import { DataList, type DataColumn } from "@/components/data/data-list";
import { FilterChips } from "@/components/data/filter-chips";
import { Pagination } from "@/components/data/pagination";
import { SearchBox } from "@/components/data/search-box";
import { formatQty, sanitizeSearch } from "../_lib/order-logic";
import type { BatchOption } from "../_lib/types";
import { ItemStatusBadge, PriceStatusBadge } from "./badges";
import { BULK_NAME, BulkItemActions } from "./bulk-item-actions";

type Detail = Tables<"v_order_item_details">;
const PAGE_SIZE = 25;
export const BULK_FORM_ID = "bulk-items";

type Params = { tab?: string; q?: string; status?: string; price?: string; review?: string; batch?: string };

export async function loadCollectingBatches(): Promise<BatchOption[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("batches").select("id, code, name").eq("status", "COLLECTING").order("created_at", { ascending: false });
  return data ?? [];
}

export async function ItemsView({ user, params, page }: { user: CurrentUser; params: Params; page: number }) {
  const supabase = await createClient();
  const from = (page - 1) * PAGE_SIZE;
  let query = supabase
    .from("v_order_item_details")
    .select("*", { count: "exact" })
    .order("order_date", { ascending: false })
    .order("so_number", { ascending: false })
    .order("line_no")
    .range(from, from + PAGE_SIZE - 1);

  const q = sanitizeSearch(params.q);
  if (q) {
    query = query.or(
      `so_number.ilike.%${q}%,customer_name.ilike.%${q}%,requested_text.ilike.%${q}%,product_name.ilike.%${q}%`,
    );
  }
  if (params.status && (ITEM_STATUSES as readonly string[]).includes(params.status)) query = query.eq("status", params.status);
  if (params.price && (PRICE_STATUSES as readonly string[]).includes(params.price)) query = query.eq("price_status", params.price);
  if (params.review === "1") query = query.eq("needs_review", true);
  if (params.batch === "none") query = query.is("batch_id", null);
  else if (params.batch && /^[0-9a-f-]{36}$/i.test(params.batch)) query = query.eq("batch_id", params.batch);

  const [{ data, count, error }, batches] = await Promise.all([query, loadCollectingBatches()]);
  if (error) throw error;
  const rows = (data ?? []) as Detail[];
  const showCost = can(user, "finance.view_cost");
  const canBulk = ["order.update", "order.cancel", "status.jp", "status.vn", "batch.write"].some((p) => user.permissions.includes(p));

  const columns: DataColumn<Detail>[] = [
    {
      key: "text",
      header: "Lời khách / sản phẩm",
      primary: true,
      cell: (r) => (
        <div className="min-w-0 max-lg:pr-0">
          <p className="font-medium text-ink">{r.requested_text}</p>
          {r.product_name ? (
            <p className="text-xs text-ink-muted">
              {r.product_name}
              {r.variant_label && r.variant_label !== "Mặc định" ? ` · ${r.variant_label}` : ""}
            </p>
          ) : (
            <p className="text-xs text-yamabuki-ink">Chưa khớp SKU</p>
          )}
        </div>
      ),
    },
    {
      key: "order",
      header: "Đơn",
      cell: (r) => (
        <div className="text-right lg:text-left">
          <Link
            href={`/orders/${r.sales_order_id}`}
            className="inline-flex min-h-11 items-center font-semibold text-primary underline-offset-4 hover:underline lg:min-h-0"
          >
            {r.so_number}
          </Link>
          <p className="text-xs text-ink-muted">{r.customer_name}</p>
        </div>
      ),
    },
    { key: "qty", header: "SL", align: "right", cell: (r) => formatQty(r.qty) },
    {
      key: "status",
      header: "Trạng thái hàng",
      cell: (r) => (
        <span className="inline-flex flex-wrap justify-end gap-1.5">
          <ItemStatusBadge status={r.status} />
          {r.needs_review ? <StatusBadge tone="yamabuki" label="Cần xác nhận" title={r.review_reason ?? undefined} /> : null}
        </span>
      ),
    },
    {
      key: "price",
      header: "Giá bán",
      cell: (r) => (
        <div className="text-right lg:text-left">
          <PriceStatusBadge status={r.price_status} />
          {r.unit_price_vnd != null ? <p className="mt-0.5 text-xs tabular-nums text-ink-muted">{formatVND(r.unit_price_vnd)}/đv</p> : null}
        </div>
      ),
    },
    ...(showCost
      ? [{ key: "cost", header: "Giá vốn/đv", align: "right" as const, cell: (r: Detail) => formatVND(r.unit_cost_vnd) }]
      : []),
    { key: "batch", header: "Đợt", cell: (r) => r.batch_code ?? <span className="text-ink-muted">—</span> },
  ];

  const hasFilter = Boolean(params.q || params.status || params.price || params.review || params.batch);

  return (
    <>
      <div className="flex flex-col gap-3">
        <SearchBox defaultValue={params.q ?? ""} placeholder="Tìm số đơn, khách, lời khách, sản phẩm…" label="Tìm dòng hàng" className="sm:max-w-md" />
        <FilterGroup label="Trạng thái hàng">
          <FilterChips
            basePath="/orders"
            params={params}
            paramName="status"
            label="Lọc theo trạng thái hàng"
            active={params.status}
            options={ITEM_STATUSES.map((s) => ({ value: s, label: ITEM_STATUS_LABEL[s] }))}
          />
        </FilterGroup>
        <FilterGroup label="Trạng thái giá">
          <FilterChips
            basePath="/orders"
            params={params}
            paramName="price"
            label="Lọc theo trạng thái giá"
            active={params.price}
            options={PRICE_STATUSES.map((s) => ({ value: s, label: PRICE_STATUS_LABEL[s] }))}
          />
        </FilterGroup>
        <FilterGroup label="Khác">
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            <FilterChips
              basePath="/orders"
              params={params}
              paramName="review"
              label="Lọc dòng cần xác nhận"
              active={params.review}
              allLabel={null}
              options={[{ value: "1", label: "Cần xác nhận" }]}
            />
            <FilterChips
              basePath="/orders"
              params={params}
              paramName="batch"
              label="Lọc theo đợt"
              active={params.batch}
              allLabel={null}
              options={[
                { value: "none", label: "Chưa gán đợt" },
                ...batches.map((b) => ({ value: b.id, label: `Đợt ${b.code}` })),
              ]}
            />
          </div>
        </FilterGroup>
      </div>

      <DataList
        columns={columns}
        rows={rows}
        rowKey={(r) => r.id}
        caption="Danh sách dòng hàng"
        selectable={canBulk ? { name: BULK_NAME, formId: BULK_FORM_ID } : undefined}
        empty={
          <Card>
            <EmptyState
              icon={ListX}
              title={hasFilter ? "Không có dòng nào khớp bộ lọc" : "Chưa có dòng hàng"}
              description={hasFilter ? "Thử đổi từ khoá hoặc bỏ bớt bộ lọc." : "Dòng hàng xuất hiện khi bạn tạo đơn."}
            />
          </Card>
        }
      />
      <Pagination page={page} pageSize={PAGE_SIZE} total={count ?? 0} basePath="/orders" params={params} />

      {canBulk && rows.length > 0 ? (
        <BulkActionBar name={BULK_NAME} formId={BULK_FORM_ID}>
          <BulkItemActions
            formId={BULK_FORM_ID}
            items={rows.map((r) => ({ id: r.id, status: r.status }))}
            permissions={user.permissions}
            batches={batches}
          />
        </BulkActionBar>
      ) : null}
    </>
  );
}

function FilterGroup({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5 sm:flex-row sm:items-start sm:gap-3">
      <p className="text-xs font-medium text-ink-muted sm:w-28 sm:shrink-0 sm:pt-2.5">{label}</p>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
