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
import { getT } from "@/i18n/server";
import { can } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ListSkeleton } from "../products/_components/skeletons";
import { firstParam, sanitizeSearch } from "../products/_lib/form-data";
import { getNavItem } from "../products/_lib/nav-item";
import { isVendorType } from "./_lib/labels";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("nav.vendors") };
}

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

export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const t = await getT();
  const nav = getNavItem("/vendors");
  return (
    <>
      <PageHeader
        title={t(`nav.${nav.labelKey}`)}
        titleJa={nav.labelJa}
        description={t("masterData.vendor.list.description")}
      />
      <Suspense fallback={<ListSkeleton />}>
        <VendorList searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function VendorList({ searchParams }: { searchParams: SearchParams }) {
  const [user, t] = await Promise.all([getSessionUser(), getT()]);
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
      header: t("term.vendor"),
      primary: true,
      cell: (r) => (
        <Link href={`/vendors/${r.id}`} className="font-medium text-primary hover:underline focus-visible:underline">
          {r.name}
        </Link>
      ),
    },
    { key: "code", header: t("masterData.shared.colCode"), cell: (r) => <span className="tabular-nums text-ink-muted">{r.code}</span> },
    { key: "type", header: t("masterData.vendor.form.type"), cell: (r) => (isVendorType(r.type) ? t(`enums.vendorType.${r.type}`) : r.type) },
    {
      key: "url",
      header: t("masterData.vendor.list.colWebsite"),
      cell: (r) =>
        r.url ? (
          <a
            href={r.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center gap-1 text-primary hover:underline lg:min-h-0"
            aria-label={t("masterData.vendor.list.openSiteAria", { name: r.name })}
          >
            {t("masterData.vendor.list.openSite")}
            <ExternalLink aria-hidden="true" className="size-3.5" />
          </a>
        ) : (
          "—"
        ),
    },
    {
      key: "tax",
      header: t("masterData.vendor.list.colTaxFree"),
      cell: (r) => (r.tax_free ? <Badge variant="indigo">{t("common.yes")}</Badge> : <span className="text-ink-muted">{t("common.no")}</span>),
    },
    {
      key: "status",
      header: t("masterData.shared.colStatus"),
      cell: (r) => (
        <Badge variant={r.is_active ? "matcha" : "neutral"}>
          {r.is_active ? t("masterData.shared.inUse") : t("masterData.shared.notInUse")}
        </Badge>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SearchBox defaultValue={q} placeholder={t("masterData.vendor.list.searchPlaceholder")} label={t("masterData.vendor.list.searchLabel")} />
        <Link href="/vendors/new" className={buttonVariants({})}>
          <Plus aria-hidden="true" />
          {t("masterData.vendor.list.add")}
        </Link>
      </div>
      <FilterChips
        label={t("masterData.shared.filterStatus")}
        basePath="/vendors"
        params={params}
        paramName="status"
        active={status}
        allLabel={t("masterData.shared.allStatuses")}
        options={[
          { value: "active", label: t("masterData.shared.inUse") },
          { value: "inactive", label: t("masterData.shared.notInUse") },
        ]}
      />
      {error ? (
        <Card>
          <EmptyState icon={Store} title={t("masterData.shared.loadErrorTitle")} description={t("masterData.shared.loadErrorDescription")} />
        </Card>
      ) : (
        <>
          <DataList
            columns={columns}
            rows={rows}
            rowKey={(r) => r.id}
            caption={t("masterData.vendor.list.caption")}
            empty={
              <Card>
                <EmptyState
                  icon={Store}
                  title={q || status ? t("masterData.vendor.list.emptyFilteredTitle") : t("masterData.vendor.list.emptyTitle")}
                  description={q || status ? t("masterData.shared.emptyFilterHint") : t("masterData.vendor.list.emptyDescription")}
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
