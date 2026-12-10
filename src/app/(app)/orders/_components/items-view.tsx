import Link from "next/link";
import { ListX } from "lucide-react";
import { getT } from "@/i18n/server";
import { can, type CurrentUser } from "@/lib/auth";
import { formatVND } from "@/lib/format";
import { ITEM_STATUSES, PRICE_STATUSES } from "@/lib/order-status";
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
import { displayReviewReason, formatQty, sanitizeSearch } from "../_lib/order-logic";
import { loadExpiries } from "../_lib/load-expiry";
import type { BatchOption } from "../_lib/types";
import { ItemStatusBadge, PriceStatusBadge } from "./badges";
import { ExpiryBadge } from "./expiry-badge";
import { BULK_NAME, BulkItemActions } from "./bulk-item-actions";

type Detail = Tables<"v_order_item_details">;
const PAGE_SIZE = 25;
export const BULK_FORM_ID = "bulk-items";

type Params = { tab?: string; q?: string; status?: string; price?: string; review?: string; batch?: string; expiry?: string };

export async function loadCollectingBatches(): Promise<BatchOption[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("batches").select("id, code, name").eq("status", "COLLECTING").order("created_at", { ascending: false });
  return data ?? [];
}

export async function ItemsView({ user, params, page }: { user: CurrentUser; params: Params; page: number }) {
  const t = await getT();
  const supabase = await createClient();
  const from = (page - 1) * PAGE_SIZE;
  let query = supabase
    .from("v_order_item_details")
    // "Sắp hết hạn": inner join để lọc trong DB, không giới hạn số mục.
    .select((params.expiry === "1" ? "*, v_item_expiry!inner(is_warning)" : "*") as "*", { count: "exact" })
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
  if (params.expiry === "1") query = query.eq("v_item_expiry.is_warning", true);
  if (params.review === "1") query = query.eq("needs_review", true);
  if (params.batch === "none") query = query.is("batch_id", null);
  else if (params.batch && /^[0-9a-f-]{36}$/i.test(params.batch)) query = query.eq("batch_id", params.batch);

  const [{ data, count, error }, batches] = await Promise.all([query, loadCollectingBatches()]);
  if (error) throw error;
  const rows = (data ?? []) as Detail[];
  const expiries = await loadExpiries(rows.map((r) => r.id));
  const showCost = can(user, "finance.view_cost");
  const canBulk = ["order.update", "order.cancel", "status.jp", "status.vn", "batch.write"].some((p) => user.permissions.includes(p));

  const columns: DataColumn<Detail>[] = [
    {
      key: "text",
      header: t("orders.customerText"),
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
            <p className="text-xs text-yamabuki-ink">{t("orders.unmatchedSku")}</p>
          )}
        </div>
      ),
    },
    {
      key: "order",
      header: t("orders.items.col.order"),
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
    { key: "qty", header: t("orders.qtyShort"), align: "right", cell: (r) => formatQty(r.qty) },
    {
      key: "status",
      header: t("orders.items.col.status"),
      cell: (r) => (
        <span className="inline-flex flex-wrap justify-end gap-1.5">
          <ItemStatusBadge status={r.status} />
          {r.needs_review ? <StatusBadge tone="yamabuki" label={t("term.incomplete")} title={displayReviewReason(r.review_reason, t) ?? undefined} /> : null}
          {expiries.get(r.id) ? <ExpiryBadge expiry={expiries.get(r.id)!} /> : null}
        </span>
      ),
    },
    {
      key: "price",
      header: t("orders.items.col.price"),
      cell: (r) => (
        <div className="text-right lg:text-left">
          <PriceStatusBadge status={r.price_status} />
          {r.unit_price_vnd != null ? <p className="mt-0.5 text-xs tabular-nums text-ink-muted">{t("orders.items.perUnit", { price: formatVND(r.unit_price_vnd) })}</p> : null}
        </div>
      ),
    },
    ...(showCost
      ? [{ key: "cost", header: t("orders.items.col.cost"), align: "right" as const, cell: (r: Detail) => formatVND(r.unit_cost_vnd) }]
      : []),
    { key: "batch", header: t("orders.items.col.batch"), cell: (r) => r.batch_code ?? <span className="text-ink-muted">—</span> },
  ];

  const hasFilter = Boolean(params.q || params.status || params.price || params.review || params.batch || params.expiry);

  return (
    <>
      <div className="flex flex-col gap-3">
        <SearchBox defaultValue={params.q ?? ""} placeholder={t("orders.items.searchPlaceholder")} label={t("orders.items.searchLabel")} className="sm:max-w-md" />
        <FilterGroup label={t("orders.items.groupStatus")}>
          <FilterChips
            basePath="/orders"
            params={params}
            paramName="status"
            label={t("orders.items.filterStatus")}
            active={params.status}
            options={ITEM_STATUSES.map((s) => ({ value: s, label: t(`itemStatus.${s}`) }))}
          />
        </FilterGroup>
        <FilterGroup label={t("orders.items.groupPrice")}>
          <FilterChips
            basePath="/orders"
            params={params}
            paramName="price"
            label={t("orders.items.filterPrice")}
            active={params.price}
            options={PRICE_STATUSES.map((s) => ({ value: s, label: t(`priceStatus.${s}`) }))}
          />
        </FilterGroup>
        <FilterGroup label={t("orders.items.groupOther")}>
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            <FilterChips
              basePath="/orders"
              params={params}
              paramName="review"
              label={t("orders.items.filterReview")}
              active={params.review}
              allLabel={null}
              options={[{ value: "1", label: t("term.incomplete") }]}
            />
            <FilterChips
              basePath="/orders"
              params={params}
              paramName="expiry"
              label={t("orders.expiry.filter")}
              active={params.expiry}
              allLabel={null}
              options={[{ value: "1", label: t("orders.expiry.chip") }]}
            />
            <FilterChips
              basePath="/orders"
              params={params}
              paramName="batch"
              label={t("orders.items.filterBatch")}
              active={params.batch}
              allLabel={null}
              options={[
                { value: "none", label: t("orders.items.noBatch") },
                ...batches.map((b) => ({ value: b.id, label: t("orders.items.batchChip", { code: b.code }) })),
              ]}
            />
          </div>
        </FilterGroup>
      </div>

      <DataList
        columns={columns}
        rows={rows}
        rowKey={(r) => r.id}
        caption={t("orders.items.caption")}
        selectable={canBulk ? { name: BULK_NAME, formId: BULK_FORM_ID } : undefined}
        empty={
          <Card>
            <EmptyState
              icon={ListX}
              title={hasFilter ? t("orders.items.emptyFilteredTitle") : t("orders.items.emptyTitle")}
              description={hasFilter ? t("orders.items.emptyFilteredBody") : t("orders.items.emptyBody")}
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
