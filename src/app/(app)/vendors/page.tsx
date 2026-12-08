import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ExternalLink, Plus, Store } from "lucide-react";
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
import { VENDOR_TYPE_LABEL } from "./_lib/labels";

export const metadata: Metadata = { title: "Người bán" };

const PAGE_SIZE = 20;

type Row = {
  id: string;
  code: string;
  name: string;
  type: string;
  url: string | null;
  tax_free: boolean;
  is_active: boolean;
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function Page({ searchParams }: { searchParams: SearchParams }) {
  const nav = getNavItem("/vendors");
  return (
    <>
      <PageHeader title={nav.label} titleJa={nav.labelJa} description="Cửa hàng và trang web ở Nhật nơi mua hàng." />
      <Suspense fallback={<ListSkeleton />}>
        <VendorList searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function VendorList({ searchParams }: { searchParams: SearchParams }) {
  const user = await getSessionUser();
  if (!can(user, "vendor.write")) return <AccessDenied />;

  const sp = await searchParams;
  const q = sanitizeSearch(firstParam(sp.q));
  const status = firstParam(sp.status);
  const page = parsePage(sp.page);
  const supabase = await createClient();

  let query = supabase
    .from("vendors")
    .select("id, code, name, type, url, tax_free, is_active", { count: "exact" })
    .order("code")
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (q) query = query.or(`name.ilike.%${q}%,code.ilike.%${q}%,url.ilike.%${q}%`);
  if (status === "active") query = query.eq("is_active", true);
  if (status === "inactive") query = query.eq("is_active", false);

  const { data, count, error } = await query;
  const rows = (data ?? []) as Row[];
  const params = { q: q || undefined, status: status || undefined };

  const columns: DataColumn<Row>[] = [
    {
      key: "name",
      header: "Người bán",
      primary: true,
      cell: (r) => (
        <Link href={`/vendors/${r.id}`} className="font-medium text-primary hover:underline focus-visible:underline">
          {r.name}
        </Link>
      ),
    },
    { key: "code", header: "Mã", cell: (r) => <span className="tabular-nums text-ink-muted">{r.code}</span> },
    { key: "type", header: "Loại", cell: (r) => VENDOR_TYPE_LABEL[r.type] ?? r.type },
    {
      key: "url",
      header: "Website",
      cell: (r) =>
        r.url ? (
          <a
            href={r.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center gap-1 text-primary hover:underline lg:min-h-0"
            aria-label={`Mở website ${r.name} (tab mới)`}
          >
            Mở trang
            <ExternalLink aria-hidden="true" className="size-3.5" />
          </a>
        ) : (
          "—"
        ),
    },
    {
      key: "tax",
      header: "Tax-free",
      cell: (r) => (r.tax_free ? <Badge variant="indigo">Có</Badge> : <span className="text-ink-muted">Không</span>),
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
        <SearchBox defaultValue={q} placeholder="Tìm theo tên, mã, website…" label="Tìm người bán" />
        <Link href="/vendors/new" className={buttonVariants({})}>
          <Plus aria-hidden="true" />
          Thêm người bán
        </Link>
      </div>
      <FilterChips
        label="Lọc theo trạng thái"
        basePath="/vendors"
        params={params}
        paramName="status"
        active={status}
        allLabel="Mọi trạng thái"
        options={[
          { value: "active", label: "Đang dùng" },
          { value: "inactive", label: "Ngừng dùng" },
        ]}
      />
      {error ? (
        <Card>
          <EmptyState icon={Store} title="Không tải được danh sách" description="Vui lòng thử lại sau ít phút." />
        </Card>
      ) : (
        <>
          <DataList
            columns={columns}
            rows={rows}
            rowKey={(r) => r.id}
            caption="Danh sách người bán"
            empty={
              <Card>
                <EmptyState
                  icon={Store}
                  title={q || status ? "Không tìm thấy người bán phù hợp" : "Chưa có người bán nào"}
                  description={q || status ? "Thử đổi từ khoá hoặc bỏ bộ lọc." : "Thêm cửa hàng hoặc trang web bạn hay mua hàng."}
                />
              </Card>
            }
          />
          <Pagination page={page} pageSize={PAGE_SIZE} total={count ?? 0} basePath="/vendors" params={params} />
        </>
      )}
    </div>
  );
}
