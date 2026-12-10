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
import { getT } from "@/i18n/server";
import { can } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ListSkeleton } from "../products/_components/skeletons";
import { firstParam, sanitizeSearch } from "../products/_lib/form-data";
import { getNavItem } from "../products/_lib/nav-item";
import { formatMoneyIn, formatRatePerKg, isWeightBasis } from "./_lib/labels";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("nav.carriers") };
}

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

export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const t = await getT();
  const nav = getNavItem("/carriers");
  return (
    <>
      <PageHeader
        title={t(`nav.${nav.labelKey}`)}
        titleJa={nav.labelJa}
        description={t("masterData.carrier.list.description")}
      />
      <Suspense fallback={<ListSkeleton />}>
        <CarrierList searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function CarrierList({ searchParams }: { searchParams: SearchParams }) {
  const [user, t] = await Promise.all([getSessionUser(), getT()]);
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
      header: t("nav.carriers"),
      primary: true,
      cell: (r) => (
        <div className="flex flex-wrap items-center gap-2">
          <Link href={`/carriers/${r.id}`} className="font-medium text-primary hover:underline focus-visible:underline">
            {r.name}
          </Link>
          {r.id === defaultId ? <Badge variant="shu">{t("masterData.shared.default")}</Badge> : null}
        </div>
      ),
    },
    { key: "code", header: t("masterData.shared.colCode"), cell: (r) => <span className="tabular-nums text-ink-muted">{r.code}</span> },
    { key: "rate", header: t("masterData.carrier.list.colRate"), align: "right", cell: (r) => formatRatePerKg(r.rate_currency, r.rate_per_kg) },
    { key: "basis", header: t("masterData.carrier.form.weightBasis"), cell: (r) => (isWeightBasis(r.weight_basis) ? t(`enums.weightBasis.${r.weight_basis}`) : r.weight_basis) },
    {
      key: "minfee",
      header: t("masterData.carrier.list.colMinFee"),
      align: "right",
      cell: (r) => (r.min_fee != null ? formatMoneyIn(r.rate_currency, r.min_fee) : "—"),
    },
    {
      key: "lead",
      header: t("masterData.carrier.list.colLeadTime"),
      align: "right",
      cell: (r) => (r.lead_time_days != null ? t("masterData.carrier.days", { n: r.lead_time_days }) : "—"),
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
        <SearchBox defaultValue={q} placeholder={t("masterData.carrier.list.searchPlaceholder")} label={t("masterData.carrier.list.searchLabel")} />
        <Link href="/carriers/new" className={buttonVariants({})}>
          <Plus aria-hidden="true" />
          {t("masterData.carrier.list.add")}
        </Link>
      </div>
      <FilterChips
        label={t("masterData.shared.filterStatus")}
        basePath="/carriers"
        params={params}
        paramName="status"
        active={status}
        allLabel={t("masterData.shared.allStatuses")}
        options={[
          { value: "active", label: t("masterData.shared.inUse") },
          { value: "inactive", label: t("masterData.shared.notInUse") },
        ]}
      />
      <p className="text-xs text-ink-muted">{t("masterData.carrier.list.defaultHint")}</p>
      {error ? (
        <Card>
          <EmptyState icon={Plane} title={t("masterData.shared.loadErrorTitle")} description={t("masterData.shared.loadErrorDescription")} />
        </Card>
      ) : (
        <>
          <DataList
            columns={columns}
            rows={rows}
            rowKey={(r) => r.id}
            caption={t("masterData.carrier.list.caption")}
            empty={
              <Card>
                <EmptyState
                  icon={Plane}
                  title={q || status ? t("masterData.carrier.list.emptyFilteredTitle") : t("masterData.carrier.list.emptyTitle")}
                  description={q || status ? t("masterData.shared.emptyFilterHint") : t("masterData.carrier.list.emptyDescription")}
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
