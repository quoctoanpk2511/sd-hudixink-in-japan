import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Plus, Users } from "lucide-react";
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
import { BALANCE_RULE } from "@/lib/permissions";
import { formatVND } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { ListSkeleton } from "../products/_components/skeletons";
import { firstParam, sanitizeSearch } from "../products/_lib/form-data";
import { getNavItem } from "../products/_lib/nav-item";
import { GROUP_LABEL } from "./_lib/labels";

export const metadata: Metadata = { title: "Khách hàng" };

const PAGE_SIZE = 20;

type Row = {
  id: string;
  code: string;
  name: string;
  phone: string | null;
  zalo: string | null;
  group_code: string;
  markup_pct: number | null;
  is_active: boolean;
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function Page({ searchParams }: { searchParams: SearchParams }) {
  const nav = getNavItem("/customers");
  return (
    <>
      <PageHeader
        title={nav.label}
        titleJa={nav.labelJa}
        description="Khách đặt hàng, địa chỉ giao và công nợ."
      />
      <Suspense fallback={<ListSkeleton />}>
        <CustomerList searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function CustomerList({ searchParams }: { searchParams: SearchParams }) {
  const user = await getSessionUser();
  if (!can(user, "customer.read")) return <AccessDenied />;

  const sp = await searchParams;
  const q = sanitizeSearch(firstParam(sp.q));
  const group = firstParam(sp.group);
  const status = firstParam(sp.status);
  const page = parsePage(sp.page);
  const supabase = await createClient();

  let query = supabase
    .from("customers")
    .select("id, code, name, phone, zalo, group_code, markup_pct, is_active", { count: "exact" })
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (q) query = query.or(`name.ilike.%${q}%,code.ilike.%${q}%,phone.ilike.%${q}%,zalo.ilike.%${q}%`);
  if (group in GROUP_LABEL) query = query.eq("group_code", group);
  if (status === "active") query = query.eq("is_active", true);
  if (status === "inactive") query = query.eq("is_active", false);

  const { data, count, error } = await query;
  const rows = (data ?? []) as Row[];

  // Công nợ chỉ đọc khi có payment.read (RLS cũng chặn ở DB).
  const canBalance = can(user, BALANCE_RULE);
  const balances = new Map<string, number>();
  if (canBalance && rows.length) {
    const b = await supabase
      .from("v_customer_balance")
      .select("customer_id, balance_vnd")
      .in("customer_id", rows.map((r) => r.id));
    for (const r of b.data ?? []) balances.set(r.customer_id, Number(r.balance_vnd ?? 0));
  }

  const params = { q: q || undefined, group: group || undefined, status: status || undefined };
  const filtered = Boolean(q || group || status);

  const columns: DataColumn<Row>[] = [
    {
      key: "name",
      header: "Khách hàng",
      primary: true,
      cell: (r) => (
        <Link href={`/customers/${r.id}`} className="font-medium text-primary hover:underline focus-visible:underline">
          {r.name}
        </Link>
      ),
    },
    { key: "code", header: "Mã", cell: (r) => <span className="tabular-nums text-ink-muted">{r.code}</span> },
    { key: "contact", header: "Liên hệ", cell: (r) => [r.phone, r.zalo && `Zalo ${r.zalo}`].filter(Boolean).join(" · ") || "—" },
    { key: "group", header: "Nhóm", cell: (r) => GROUP_LABEL[r.group_code] ?? r.group_code },
    {
      key: "markup",
      header: "% lãi riêng",
      align: "right",
      hideOnMobile: true,
      cell: (r) => (r.markup_pct != null ? `${r.markup_pct}%` : "—"),
    },
    ...(canBalance
      ? [
          {
            key: "balance",
            header: "Công nợ",
            align: "right" as const,
            cell: (r: Row) => {
              const v = balances.get(r.id) ?? 0;
              return <span className={v > 0 ? "font-medium text-shu-ink" : ""}>{formatVND(v)}</span>;
            },
          },
        ]
      : []),
    {
      key: "status",
      header: "Trạng thái",
      cell: (r) => <Badge variant={r.is_active ? "matcha" : "neutral"}>{r.is_active ? "Hoạt động" : "Ngừng"}</Badge>,
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SearchBox defaultValue={q} placeholder="Tìm theo tên, mã, số điện thoại, Zalo…" label="Tìm khách hàng" />
        {can(user, "customer.write") ? (
          <Link href="/customers/new" className={buttonVariants({})}>
            <Plus aria-hidden="true" />
            Thêm khách hàng
          </Link>
        ) : null}
      </div>
      <FilterChips
        label="Lọc theo nhóm khách"
        basePath="/customers"
        params={params}
        paramName="group"
        active={group}
        allLabel="Mọi nhóm"
        options={Object.entries(GROUP_LABEL).map(([value, label]) => ({ value, label }))}
      />
      <FilterChips
        label="Lọc theo trạng thái"
        basePath="/customers"
        params={params}
        paramName="status"
        active={status}
        allLabel="Mọi trạng thái"
        options={[
          { value: "active", label: "Hoạt động" },
          { value: "inactive", label: "Ngừng" },
        ]}
      />
      {error ? (
        <Card>
          <EmptyState icon={Users} title="Không tải được danh sách" description="Vui lòng thử lại sau ít phút." />
        </Card>
      ) : (
        <>
          <DataList
            columns={columns}
            rows={rows}
            rowKey={(r) => r.id}
            caption="Danh sách khách hàng"
            empty={
              <Card>
                <EmptyState
                  icon={Users}
                  title={filtered ? "Không tìm thấy khách hàng phù hợp" : "Chưa có khách hàng nào"}
                  description={filtered ? "Thử đổi từ khoá hoặc bỏ bớt bộ lọc." : "Thêm khách hàng đầu tiên để bắt đầu nhận đơn."}
                />
              </Card>
            }
          />
          <Pagination page={page} pageSize={PAGE_SIZE} total={count ?? 0} basePath="/customers" params={params} />
        </>
      )}
    </div>
  );
}
