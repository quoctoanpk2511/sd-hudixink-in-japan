import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Plane, Plus } from "lucide-react";
import { AccessDenied } from "@/components/layout/access-denied";
import { PageHeader } from "@/components/layout/page-header";
import { getSessionUser } from "@/components/layout/session";
import { DataList, type DataColumn } from "@/components/data/data-list";
import { FilterChips } from "@/components/data/filter-chips";
import { Pagination } from "@/components/data/pagination";
import { parsePage } from "@/components/data/pagination-utils";
import { SearchBox } from "@/components/data/search-box";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { can } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ListSkeleton } from "../products/_components/skeletons";
import { firstParam, sanitizeSearch } from "../products/_lib/form-data";
import { getNavItem } from "../products/_lib/nav-item";
import { formatMoneyIn, formatRatePerKg, WEIGHT_BASIS_LABEL } from "./_lib/labels";

export const metadata: Metadata = { title: "Vận chuyển" };

const PAGE_SIZE = 20;

type Row = {
  id: string;
  code: string;
  name: string;
  contact: string | null;
  rate_per_kg: number | null;
  rate_currency: string;
  weight_basis: string;
  min_fee: number | null;
  lead_time_days: number | null;
  is_active: boolean;
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function Page({ searchParams }: { searchParams: SearchParams }) {
  const nav = getNavItem("/carriers");
  return (
    <>
      <PageHeader
        title={nav.label}
        titleJa={nav.labelJa}
        description="Đơn vị vận chuyển Nhật - Việt, đơn giá cước và cách tính cân."
      />
      <Suspense fallback={<ListSkeleton />}>
        <CarrierList searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function CarrierList({ searchParams }: { searchParams: SearchParams }) {
  const user = await getSessionUser();
  if (!can(user, "carrier.write")) return <AccessDenied />;

  const sp = await searchParams;
  const q = sanitizeSearch(firstParam(sp.q));
  const status = firstParam(sp.status);
  const page = parsePage(sp.page);
  const supabase = await createClient();

  let query = supabase
    .from("carriers")
    .select("id, code, name, contact, rate_per_kg, rate_currency, weight_basis, min_fee, lead_time_days, is_active", {
      count: "exact",
    })
    .order("code")
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (q) query = query.or(`name.ilike.%${q}%,code.ilike.%${q}%,contact.ilike.%${q}%`);
  if (status === "active") query = query.eq("is_active", true);
  if (status === "inactive") query = query.eq("is_active", false);

  const [{ data, count, error }, setting] = await Promise.all([
    query,
    supabase.from("app_settings").select("value").eq("key", "default_carrier_id").maybeSingle(),
  ]);
  const rows = (data ?? []) as Row[];
  const defaultId = typeof setting.data?.value === "string" ? setting.data.value : null;
  const params = { q: q || undefined, status: status || undefined };

  const columns: DataColumn<Row>[] = [
    {
      key: "name",
      header: "Đơn vị vận chuyển",
      primary: true,
      cell: (r) => (
        <div className="flex flex-wrap items-center gap-2">
          <Link href={`/carriers/${r.id}`} className="font-medium text-primary hover:underline focus-visible:underline">
            {r.name}
          </Link>
          {r.id === defaultId ? <Badge variant="shu">Mặc định</Badge> : null}
        </div>
      ),
    },
    { key: "code", header: "Mã", cell: (r) => <span className="tabular-nums text-ink-muted">{r.code}</span> },
    { key: "rate", header: "Đơn giá", align: "right", cell: (r) => formatRatePerKg(r.rate_currency, r.rate_per_kg) },
    { key: "basis", header: "Cách tính cân", cell: (r) => WEIGHT_BASIS_LABEL[r.weight_basis] ?? r.weight_basis },
    {
      key: "minfee",
      header: "Phí tối thiểu",
      align: "right",
      cell: (r) => (r.min_fee != null ? formatMoneyIn(r.rate_currency, r.min_fee) : "—"),
    },
    {
      key: "lead",
      header: "Thời gian dự kiến",
      align: "right",
      cell: (r) => (r.lead_time_days != null ? `${r.lead_time_days} ngày` : "—"),
    },
    {
      key: "status",
      header: "Trạng thái",
      cell: (r) => <Badge variant={r.is_active ? "matcha" : "neutral"}>{r.is_active ? "Đang dùng" : "Ngừng dùng"}</Badge>,
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SearchBox defaultValue={q} placeholder="Tìm theo tên, mã, liên hệ…" label="Tìm đơn vị vận chuyển" />
        <Link href="/carriers/new" className={buttonVariants({})}>
          <Plus aria-hidden="true" />
          Thêm đơn vị vận chuyển
        </Link>
      </div>
      <FilterChips
        label="Lọc theo trạng thái"
        basePath="/carriers"
        params={params}
        paramName="status"
        active={status}
        allLabel="Mọi trạng thái"
        options={[
          { value: "active", label: "Đang dùng" },
          { value: "inactive", label: "Ngừng dùng" },
        ]}
      />
      <p className="text-xs text-ink-muted">
        Đơn vị mặc định (dùng để ước tính cước) được chọn ở mục Cài đặt.
      </p>
      {error ? (
        <Card>
          <EmptyState icon={Plane} title="Không tải được danh sách" description="Vui lòng thử lại sau ít phút." />
        </Card>
      ) : (
        <>
          <DataList
            columns={columns}
            rows={rows}
            rowKey={(r) => r.id}
            caption="Danh sách đơn vị vận chuyển"
            empty={
              <Card>
                <EmptyState
                  icon={Plane}
                  title={q || status ? "Không tìm thấy đơn vị phù hợp" : "Chưa có đơn vị vận chuyển nào"}
                  description={q || status ? "Thử đổi từ khoá hoặc bỏ bộ lọc." : "Thêm đơn vị vận chuyển để ước tính cước và lập đợt hàng."}
                />
              </Card>
            }
          />
          <Pagination page={page} pageSize={PAGE_SIZE} total={count ?? 0} basePath="/carriers" params={params} />
        </>
      )}
    </div>
  );
}
