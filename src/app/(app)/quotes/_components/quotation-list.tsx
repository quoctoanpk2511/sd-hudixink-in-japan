import Link from "next/link";
import { FileText, Plus } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDate, formatVND } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/lib/supabase/database.types";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusBadge } from "@/components/ui/status-badge";
import { DataList, type DataColumn } from "@/components/data/data-list";
import { FilterChips } from "@/components/data/filter-chips";
import { Pagination } from "@/components/data/pagination";
import { SearchBox } from "@/components/data/search-box";
import { sanitizeSearch, todayISO } from "../../orders/_lib/order-logic";
import { isQuotationExpired, isQuotationStatus, QUOTATION_STATUSES, QUOTATION_TONE } from "../_lib/quotation";

type Summary = Tables<"v_quotation_summary">;
const PAGE_SIZE = 20;
const LINK = "inline-flex min-h-11 items-center font-semibold text-primary underline-offset-4 hover:underline lg:min-h-0";

/** Danh sách chứng từ báo giá (QT-). */
export async function QuotationList({
  params,
  page,
  canCreate,
}: {
  params: { q?: string; status?: string };
  page: number;
  canCreate: boolean;
}) {
  const t = await getT();
  const supabase = await createClient();
  const from = (page - 1) * PAGE_SIZE;
  let query = supabase
    .from("v_quotation_summary")
    .select("*", { count: "exact" })
    .order("quote_date", { ascending: false })
    .order("qt_number", { ascending: false })
    .range(from, from + PAGE_SIZE - 1);
  const q = sanitizeSearch(params.q);
  if (q) query = query.or(`qt_number.ilike.%${q}%,customer_name.ilike.%${q}%`);
  if (isQuotationStatus(params.status)) query = query.eq("status", params.status);
  const { data, count, error } = await query;
  if (error) throw error;
  const rows = (data ?? []) as Summary[];
  const today = todayISO();
  const filtered = Boolean(params.q || params.status);

  const columns: DataColumn<Summary>[] = [
    {
      key: "no",
      header: t("quotes.qt.number"),
      primary: true,
      cell: (r) => (
        <Link href={`/quotes/${r.id}`} className={LINK}>
          {r.qt_number}
        </Link>
      ),
    },
    { key: "customer", header: t("term.customer"), cell: (r) => r.customer_name },
    { key: "date", header: t("quotes.qt.date"), cell: (r) => formatDate(r.quote_date) },
    {
      key: "valid",
      header: t("quotes.qt.validUntil"),
      hideOnMobile: true,
      cell: (r) => (r.valid_until ? formatDate(r.valid_until) : <span className="text-ink-muted">—</span>),
    },
    { key: "owner", header: t("orders.detail.owner"), cell: (r) => r.owner_name ?? "—" },
    { key: "lines", header: t("orders.list.col.items"), align: "right", cell: (r) => r.line_count ?? 0 },
    { key: "total", header: t("quotes.qt.total"), align: "right", cell: (r) => formatVND(r.total_vnd) },
    {
      key: "status",
      header: t("orders.list.col.status"),
      cell: (r) => {
        const s = isQuotationStatus(r.status) ? r.status : "DRAFT";
        return (
          <span className="inline-flex flex-wrap justify-end gap-1.5 lg:justify-start">
            <StatusBadge tone={QUOTATION_TONE[s]} label={t(`enums.quotationStatus.${s}`)} />
            {isQuotationExpired(s, r.valid_until, today) ? <StatusBadge tone="yamabuki" label={t("quotes.qt.expired")} /> : null}
          </span>
        );
      },
    },
    {
      key: "so",
      header: t("term.salesOrder"),
      cell: (r) =>
        r.sales_order_id ? (
          <Link href={`/orders/${r.sales_order_id}`} className={LINK}>
            {r.so_number}
          </Link>
        ) : (
          <span className="text-ink-muted">—</span>
        ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <SearchBox
          defaultValue={params.q ?? ""}
          placeholder={t("quotes.qt.searchPlaceholder")}
          label={t("quotes.qt.searchLabel")}
          className="sm:max-w-md sm:flex-1"
        />
        {canCreate ? (
          <Link href="/quotes/new" className={buttonVariants({ className: "w-full sm:w-auto" })}>
            <Plus aria-hidden="true" />
            {t("quotes.qt.create")}
          </Link>
        ) : null}
      </div>
      <FilterChips
        basePath="/quotes"
        params={params}
        paramName="status"
        label={t("quotes.qt.filterStatus")}
        active={params.status}
        options={QUOTATION_STATUSES.map((value) => ({ value, label: t(`enums.quotationStatus.${value}`) }))}
      />
      <DataList
        columns={columns}
        rows={rows}
        rowKey={(r) => r.id!}
        caption={t("quotes.qt.listCaption")}
        empty={
          <Card>
            <EmptyState
              icon={FileText}
              title={filtered ? t("quotes.qt.emptyFiltered") : t("quotes.qt.emptyTitle")}
              description={filtered ? t("orders.list.emptyFilteredBody") : t("quotes.qt.emptyBody")}
            />
          </Card>
        }
      />
      <Pagination page={page} pageSize={PAGE_SIZE} total={count ?? 0} basePath="/quotes" params={params} />
    </div>
  );
}
