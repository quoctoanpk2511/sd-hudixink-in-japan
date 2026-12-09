import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { HandCoins } from "lucide-react";
import { AccessDenied } from "@/components/layout/access-denied";
import { PageHeader } from "@/components/layout/page-header";
import { ListPageSkeleton } from "@/components/layout/page-skeletons";
import { getSessionUser } from "@/components/layout/session";
import { DataList, type DataColumn } from "@/components/data/data-list";
import { FilterChips } from "@/components/data/filter-chips";
import { SearchBox } from "@/components/data/search-box";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { StatCard } from "@/components/ui/stat-card";
import { can } from "@/lib/auth";
import { BALANCE_RULE } from "@/lib/permissions";
import { formatDate, formatVND } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { firstParam, sanitizeSearch } from "../products/_lib/form-data";
import { agingOf } from "./_components/aging";

export const metadata: Metadata = { title: "Công nợ" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
type Filter = "owing" | "prepaid" | "all";

type Row = {
  customer_id: string;
  code: string;
  name: string;
  delivered_vnd: number;
  paid_vnd: number;
  balance_vnd: number;
  last_payment_at: string | null;
  oldest_unpaid_delivery_at: string | null;
};

const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase();

export default function Page({ searchParams }: { searchParams: SearchParams }) {
  return (
    <>
      <PageHeader
        title="Công nợ"
        titleJa="売掛金"
        description="Số tiền từng khách còn nợ: hàng đã giao trừ tiền đã thanh toán."
      />
      <Suspense fallback={<ListPageSkeleton columns={6} stats={3} actions={false} />}>
        <ReceivablesList searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function ReceivablesList({ searchParams }: { searchParams: SearchParams }) {
  const [user, sp] = await Promise.all([getSessionUser(), searchParams]);
  if (!can(user, BALANCE_RULE)) return <AccessDenied />;

  const q = sanitizeSearch(firstParam(sp.q));
  const f = firstParam(sp.filter);
  const filter: Filter = f === "prepaid" || f === "all" ? f : "owing";

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("v_customer_balance")
    .select("customer_id, code, name, delivered_vnd, paid_vnd, balance_vnd, last_payment_at, oldest_unpaid_delivery_at")
    .limit(2000);
  if (error) {
    return (
      <Card>
        <EmptyState icon={HandCoins} title="Không tải được công nợ" description="Vui lòng thử lại sau ít phút." />
      </Card>
    );
  }
  const all = ((data ?? []) as unknown as Row[]).map((r) => ({
    ...r,
    delivered_vnd: Number(r.delivered_vnd ?? 0),
    paid_vnd: Number(r.paid_vnd ?? 0),
    balance_vnd: Number(r.balance_vnd ?? 0),
  }));

  // KPI luôn tính trên toàn bộ khách, không phụ thuộc bộ lọc.
  const owing = all.filter((r) => r.balance_vnd > 0);
  const prepaid = all.filter((r) => r.balance_vnd < 0);
  const totalOwed = owing.reduce((s, r) => s + r.balance_vnd, 0);
  const totalPrepaid = prepaid.reduce((s, r) => s - r.balance_vnd, 0);

  const needle = fold(q);
  const rows = all
    .filter((r) => (filter === "owing" ? r.balance_vnd > 0 : filter === "prepaid" ? r.balance_vnd < 0 : true))
    .filter((r) => !needle || fold(r.name).includes(needle) || fold(r.code).includes(needle))
    .sort((a, b) => b.balance_vnd - a.balance_vnd || a.name.localeCompare(b.name, "vi"));

  const now = new Date();
  const params = { q: q || undefined, filter: f || undefined };

  const columns: DataColumn<Row>[] = [
    {
      key: "name",
      header: "Khách hàng",
      primary: true,
      cell: (r) => (
        <Link
          href={`/receivables/${r.customer_id}`}
          className="font-medium text-primary hover:underline focus-visible:underline"
        >
          {r.name}
          <span className="ml-2 text-xs font-normal text-ink-muted tabular-nums">{r.code}</span>
        </Link>
      ),
    },
    {
      key: "balance",
      header: "Còn nợ",
      align: "right",
      cell: (r) =>
        r.balance_vnd < 0 ? (
          <span className="font-medium text-matcha-ink">Trả trước {formatVND(-r.balance_vnd)}</span>
        ) : (
          <span className={r.balance_vnd > 0 ? "font-semibold text-shu-ink" : "text-ink-muted"}>
            {formatVND(r.balance_vnd)}
          </span>
        ),
    },
    { key: "delivered", header: "Đã giao", align: "right", cell: (r) => formatVND(r.delivered_vnd) },
    { key: "paid", header: "Đã trả", align: "right", cell: (r) => formatVND(r.paid_vnd) },
    {
      key: "aging",
      header: "Nợ lâu nhất",
      cell: (r) => {
        const a = agingOf(r.balance_vnd, r.oldest_unpaid_delivery_at, now);
        return a ? <Badge variant={a.variant}>{a.days} ngày</Badge> : <span className="text-ink-muted">—</span>;
      },
    },
    { key: "last", header: "Trả gần nhất", cell: (r) => formatDate(r.last_payment_at) },
  ];

  const filtered = Boolean(q) || filter !== "owing";

  return (
    <div className="space-y-5">
      <section aria-label="Tổng quan công nợ" className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Tổng còn nợ" value={formatVND(totalOwed)} tone={totalOwed > 0 ? "shu" : "neutral"} />
        <StatCard label="Số khách còn nợ" value={owing.length} tone="ai" />
        <StatCard label="Khách trả trước" value={formatVND(totalPrepaid)} tone="matcha" hint={`${prepaid.length} khách`} />
      </section>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <SearchBox defaultValue={q} placeholder="Tìm theo tên hoặc mã khách…" label="Tìm khách hàng" />
        <FilterChips
          label="Lọc công nợ"
          basePath="/receivables"
          params={params}
          paramName="filter"
          active={filter}
          allLabel={null}
          options={[
            { value: "owing", label: "Còn nợ", count: owing.length },
            { value: "prepaid", label: "Trả trước", count: prepaid.length },
            { value: "all", label: "Tất cả", count: all.length },
          ]}
        />
      </div>

      <DataList
        columns={columns}
        rows={rows}
        rowKey={(r) => r.customer_id}
        caption="Công nợ theo khách hàng"
        empty={
          <Card>
            <EmptyState
              icon={HandCoins}
              title={filtered ? "Không có khách phù hợp" : "Chưa có khách nào còn nợ"}
              description={
                filtered ? "Thử đổi từ khoá hoặc chuyển bộ lọc." : "Khi hàng được giao mà chưa thu đủ tiền, khách sẽ hiện ở đây."
              }
            />
          </Card>
        }
      />
    </div>
  );
}
