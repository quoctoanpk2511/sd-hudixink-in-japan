import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PackageSearch, Plus } from "lucide-react";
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
import { formatVND } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { firstParam, sanitizeSearch } from "./_lib/form-data";
import { getNavItem } from "./_lib/nav-item";
import { priceRange } from "./_lib/price-summary";
import { ListSkeleton } from "./_components/skeletons";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("nav.products") };
}

const PAGE_SIZE = 20;

type Row = {
  id: string;
  sku: string;
  name_vi: string;
  name_origin: string | null;
  is_active: boolean;
  brands: { name: string } | null;
  categories: { name: string } | null;
  product_variants: { id: string; is_active: boolean }[];
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const t = await getT();
  const nav = getNavItem("/products");
  return (
    <>
      <PageHeader
        title={t(`nav.${nav.labelKey}`)}
        titleJa={nav.labelJa}
        description={t("masterData.product.list.description")}
      />
      <Suspense fallback={<ListSkeleton />}>
        <ProductList searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function ProductList({ searchParams }: { searchParams: SearchParams }) {
  const [user, t] = await Promise.all([getSessionUser(), getT()]);
  if (!can(user, "product.read")) return <AccessDenied />;

  const sp = await searchParams;
  const q = sanitizeSearch(firstParam(sp.q));
  const category = firstParam(sp.category);
  const status = firstParam(sp.status);
  const page = parsePage(sp.page);
  const supabase = await createClient();

  const categories = await supabase.from("categories").select("id, name").eq("is_active", true).order("sort_order");

  // Tìm gần đúng (không dấu, bí danh, thương hiệu) qua RPC, hợp với ilike theo tên/SKU.
  let matchIds: string[] = [];
  if (q) {
    const rpc = await supabase.rpc("search_variants", { p_query: q, p_limit: 50 });
    matchIds = [...new Set((rpc.data ?? []).map((r) => r.product_id))];
  }

  let query = supabase
    .from("products")
    .select(
      "id, sku, name_vi, name_origin, is_active, brands(name), categories(name), product_variants(id, is_active)",
      { count: "exact" },
    )
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (q) {
    const parts = [`name_vi.ilike.%${q}%`, `name_origin.ilike.%${q}%`, `sku.ilike.%${q}%`];
    if (matchIds.length) parts.push(`id.in.(${matchIds.join(",")})`);
    query = query.or(parts.join(","));
  }
  if (category) query = query.eq("category_id", category);
  if (status === "active") query = query.eq("is_active", true);
  if (status === "inactive") query = query.eq("is_active", false);

  const { data, count, error } = await query;
  const rows = (data ?? []) as unknown as Row[];
  // Giá bán gần nhất bị khoá theo cột; đọc qua v_variant_prices (null khi thiếu finance.view_price).
  const lastPrice = new Map<string, number | null>();
  if (rows.length > 0) {
    const prices = await supabase
      .from("v_variant_prices")
      .select("variant_id, last_price_vnd")
      .in("product_id", rows.map((r) => r.id));
    if (prices.error) throw prices.error;
    for (const p of prices.data ?? []) if (p.variant_id) lastPrice.set(p.variant_id, p.last_price_vnd);
  }
  const total = count ?? 0;
  const canWrite = can(user, "product.write");
  const params = { q: q || undefined, category: category || undefined, status: status || undefined };

  const columns: DataColumn<Row>[] = [
    {
      key: "name",
      header: t("term.material"),
      primary: true,
      cell: (r) => (
        <div className="min-w-0">
          <Link href={`/products/${r.id}`} className="font-medium text-primary hover:underline focus-visible:underline">
            {r.name_vi}
          </Link>
          {r.name_origin ? (
            <div lang="ja" className="font-jp text-xs text-ink-muted">
              {r.name_origin}
            </div>
          ) : null}
        </div>
      ),
    },
    { key: "sku", header: t("masterData.product.list.colSku"), cell: (r) => <span className="tabular-nums text-ink-muted">{r.sku}</span> },
    { key: "brand", header: t("masterData.product.form.brand"), cell: (r) => r.brands?.name ?? "—" },
    { key: "category", header: t("masterData.product.form.category"), cell: (r) => r.categories?.name ?? "—" },
    {
      key: "variants",
      header: t("term.variant"),
      align: "right",
      cell: (r) => r.product_variants.filter((v) => v.is_active).length,
    },
    {
      key: "price",
      header: t("masterData.product.variant.lastPrice"),
      align: "right",
      cell: (r) => {
        const range = priceRange(r.product_variants.filter((v) => v.is_active).map((v) => lastPrice.get(v.id) ?? null));
        if (!range) return "—";
        return range.min === range.max ? formatVND(range.min) : `${formatVND(range.min)} – ${formatVND(range.max)}`;
      },
    },
    {
      key: "status",
      header: t("masterData.shared.colStatus"),
      cell: (r) => (
        <Badge variant={r.is_active ? "matcha" : "neutral"}>
          {r.is_active ? t("masterData.product.onSale") : t("masterData.product.discontinued")}
        </Badge>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SearchBox scan defaultValue={q} placeholder={t("masterData.product.list.searchPlaceholder")} label={t("masterData.product.list.searchLabel")} />
        {canWrite ? (
          <Link href="/products/new" className={buttonVariants({})}>
            <Plus aria-hidden="true" />
            {t("masterData.product.list.add")}
          </Link>
        ) : null}
      </div>
      <FilterChips
        label={t("masterData.product.list.filterCategory")}
        basePath="/products"
        params={params}
        paramName="category"
        active={category}
        allLabel={t("masterData.product.list.allCategories")}
        options={(categories.data ?? []).map((c) => ({ value: c.id, label: c.name }))}
      />
      <FilterChips
        label={t("masterData.shared.filterStatus")}
        basePath="/products"
        params={params}
        paramName="status"
        active={status}
        allLabel={t("masterData.shared.allStatuses")}
        options={[
          { value: "active", label: t("masterData.product.onSale") },
          { value: "inactive", label: t("masterData.product.discontinued") },
        ]}
      />
      {error ? (
        <Card>
          <EmptyState icon={PackageSearch} title={t("masterData.shared.loadErrorTitle")} description={t("masterData.shared.loadErrorDescription")} />
        </Card>
      ) : (
        <>
          <DataList
            columns={columns}
            rows={rows}
            rowKey={(r) => r.id}
            caption={t("masterData.product.list.caption")}
            empty={
              <Card>
                <EmptyState
                  icon={PackageSearch}
                  title={q || category || status ? t("masterData.product.list.emptyFilteredTitle") : t("masterData.product.list.emptyTitle")}
                  description={q || category || status ? t("masterData.shared.emptyFilterHint") : t("masterData.product.list.emptyDescription")}
                />
              </Card>
            }
          />
          <Pagination page={page} pageSize={PAGE_SIZE} total={total} basePath="/products" params={params} />
        </>
      )}
    </div>
  );
}
