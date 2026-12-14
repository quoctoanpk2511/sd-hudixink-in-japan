import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { AccessDenied } from "@/components/layout/access-denied";
import { PageHeader } from "@/components/layout/page-header";
import { getSessionUser } from "@/components/layout/session";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getT } from "@/i18n/server";
import { can } from "@/lib/auth";
import { recordCurrency, type CostCurrency } from "@/lib/cost-currency";
import { getCostCurrency } from "@/lib/settings";
import { createClient } from "@/lib/supabase/server";
import { addAliasAction, deleteAliasAction, deleteProductAction, saveProductAction, saveVariantAction } from "../actions";
import { DeleteRecordDialog } from "../_components/delete-record-dialog";
import { DetailSkeleton } from "../_components/skeletons";
import { ProductForm } from "../_components/product-form";
import { VariantCard, type VariantView } from "../_components/variant-card";
import { isUuid } from "../_lib/form-data";
import { isRestriction } from "../_lib/labels";
import { getNavItem } from "../_lib/nav-item";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("masterData.product.detail.title") };
}

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<DetailSkeleton cards={3} />}>
      <ProductDetail params={params} />
    </Suspense>
  );
}

type VariantRow = {
  id: string;
  variant_sku: string;
  label: string;
  jan_code: string | null;
  weight_g: number | null;
  is_active: boolean;
  product_aliases: { id: string; alias: string }[];
};

async function ProductDetail({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, user, t] = await Promise.all([params, getSessionUser(), getT()]);
  if (!can(user, "product.read")) return <AccessDenied />;
  if (!isUuid(id)) notFound();

  const canWrite = can(user, "product.write");
  const canCost = can(user, "finance.view_cost");
  const supabase = await createClient();
  const costCurrency = await getCostCurrency();

  // Giá vốn tham khảo và giá bán gần nhất bị khoá theo cột ở DB: giá vốn đọc qua variant_ref_costs()
  // (finance.view_cost), giá bán qua view v_variant_prices (null khi thiếu finance.view_price).
  const variantCols = "id, variant_sku, label, jan_code, weight_g, is_active, product_aliases(id, alias)";

  const [productRes, variantsRes, brands, categories, pricesRes] = await Promise.all([
    supabase
      .from("products")
      .select("id, sku, name_vi, name_origin, brand_id, category_id, uom, markup_pct, shipping_restrictions, source_url, note, is_active, brands(name), categories(name)")
      .eq("id", id)
      .maybeSingle(),
    supabase.from("product_variants").select(variantCols).eq("product_id", id).order("created_at"),
    canWrite ? supabase.from("brands").select("id, name").eq("is_active", true).order("name") : Promise.resolve({ data: [] }),
    canWrite ? supabase.from("categories").select("id, name").eq("is_active", true).order("sort_order") : Promise.resolve({ data: [] }),
    supabase.from("v_variant_prices").select("variant_id, last_price_vnd").eq("product_id", id),
  ]);
  const product = productRes.data;
  if (!product) notFound();

  if (pricesRes.error) throw pricesRes.error;
  const lastPrice = new Map((pricesRes.data ?? []).map((p) => [p.variant_id, p.last_price_vnd]));
  const refCost = new Map<string, number | null>();
  const refCostCurrency = new Map<string, CostCurrency>();
  const variantIds = ((variantsRes.data ?? []) as unknown as VariantRow[]).map((v) => v.id);
  if (canCost && variantIds.length > 0) {
    const { data } = await supabase.rpc("variant_ref_costs", { p_variant_ids: variantIds });
    for (const c of data ?? []) {
      refCost.set(c.variant_id, c.ref_cost_jpy);
      // Giá tham khảo cũ chưa có tiền tệ riêng được hiểu là JPY (như DB).
      refCostCurrency.set(c.variant_id, recordCurrency(c.ref_cost_currency, "JPY"));
    }
  }

  const variants: VariantView[] = ((variantsRes.data ?? []) as unknown as VariantRow[]).map((v) => ({
    id: v.id,
    variantSku: v.variant_sku,
    label: v.label,
    janCode: v.jan_code,
    weightG: v.weight_g,
    refCostJpy: canCost ? (refCost.get(v.id) ?? null) : undefined,
    refCostCurrency: refCostCurrency.get(v.id),
    lastPriceVnd: lastPrice.get(v.id) ?? null,
    isActive: v.is_active,
    aliases: [...v.product_aliases].sort((a, b) => a.alias.localeCompare(b.alias, "vi")),
  }));
  const nav = getNavItem("/products");

  return (
    <>
      <PageHeader
        title={product.name_vi}
        titleJa={nav.labelJa}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <span className="tabular-nums">{product.sku}</span>
            {product.brands?.name ? <span>· {product.brands.name}</span> : null}
            {product.categories?.name ? <span>· {product.categories.name}</span> : null}
            <Badge variant={product.is_active ? "matcha" : "neutral"}>
              {product.is_active ? t("masterData.product.onSale") : t("masterData.product.discontinued")}
            </Badge>
          </span>
        }
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <Link href="/products" className="inline-flex min-h-11 items-center gap-1.5 text-sm text-ink-muted hover:text-ink">
              <ArrowLeft aria-hidden="true" className="size-4" />
              {t("masterData.shared.backToList")}
            </Link>
            {can(user, "product.delete") ? (
              <DeleteRecordDialog
                id={product.id}
                action={deleteProductAction}
                title={t("masterData.product.delete.title", { name: product.name_vi })}
                warning={t("masterData.product.delete.warning", { name: product.name_vi })}
              />
            ) : null}
          </div>
        }
      />
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>{t("masterData.product.detail.infoTitle")}</CardTitle>
          </CardHeader>
          <CardContent>
            {canWrite ? (
              <ProductForm
                action={saveProductAction}
                brands={brands.data ?? []}
                categories={categories.data ?? []}
                product={{
                  id: product.id,
                  nameVi: product.name_vi,
                  nameOrigin: product.name_origin,
                  brandId: product.brand_id,
                  categoryId: product.category_id,
                  uom: product.uom,
                  markupPct: product.markup_pct,
                  shippingRestrictions: product.shipping_restrictions,
                  sourceUrl: product.source_url,
                  note: product.note,
                  isActive: product.is_active,
                }}
              />
            ) : (
              <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
                <Item label={t("masterData.product.form.nameOrigin")} value={product.name_origin} lang="ja" />
                <Item label={t("masterData.product.form.uom")} value={product.uom} />
                <Item label={t("masterData.shared.ownMarkup")} value={product.markup_pct != null ? `${product.markup_pct}%` : null} />
                <Item
                  label={t("masterData.product.form.restrictions")}
                  value={
                    product.shipping_restrictions
                      .map((r) => (isRestriction(r) ? t(`masterData.product.restriction.${r}`) : r))
                      .join(", ") || null
                  }
                />
                <Item label={t("masterData.product.form.sourceUrl")} value={product.source_url} />
                <Item label={t("common.note")} value={product.note} />
              </dl>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("masterData.product.detail.variantsTitle")}</CardTitle>
            <CardDescription>{t("masterData.product.detail.variantsDescription")}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {variants.map((v) => (
              <VariantCard
                key={v.id}
                productId={product.id}
                variant={v}
                canWrite={canWrite}
                canCost={canCost}
                costCurrency={costCurrency}
                saveAction={saveVariantAction}
                addAliasAction={addAliasAction}
                deleteAliasAction={deleteAliasAction}
              />
            ))}
            {variants.length === 0 ? <p className="text-sm text-ink-muted">{t("masterData.product.detail.noVariants")}</p> : null}
            {canWrite ? (
              <details className="rounded-lg border border-dashed border-line-strong">
                <summary className="flex min-h-11 cursor-pointer items-center px-4 text-sm font-medium text-primary">
                  {t("masterData.product.detail.addVariant")}
                </summary>
                <div className="p-4 pt-0">
                  <VariantCard
                    productId={product.id}
                    canWrite
                    canCost={canCost}
                    costCurrency={costCurrency}
                    saveAction={saveVariantAction}
                    addAliasAction={addAliasAction}
                    deleteAliasAction={deleteAliasAction}
                  />
                </div>
              </details>
            ) : null}
          </CardContent>
        </Card>
      </div>
    </>
  );
}

function Item({ label, value, lang }: { label: string; value: string | null; lang?: string }) {
  return (
    <div>
      <dt className="text-xs text-ink-muted">{label}</dt>
      <dd lang={lang} className="font-medium break-words">
        {value ?? "—"}
      </dd>
    </div>
  );
}
