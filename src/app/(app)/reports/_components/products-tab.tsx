import { Package } from "lucide-react";
import { FilterChips } from "@/components/data/filter-chips";
import { Alert } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { getT } from "@/i18n/server";
import { loadReportItems, loadVariantInfo } from "../_lib/load-items";
import { groupTotals, totals, type ReportItem } from "../_lib/profit";
import { TotalsTable } from "./totals-table";

export async function ProductsTab({ group, canViewPrice, canViewProfit }: { group?: string; canViewPrice: boolean; canViewProfit: boolean }) {
  const t = await getT();
  if (!canViewPrice) return <Alert variant="info">{t("reports.totals.needPrice")}</Alert>;
  const mode = group === "brand" || group === "category" ? group : "product";
  const [items, variants] = await Promise.all([loadReportItems(), mode === "brand" ? null : loadVariantInfo()]);

  const by = (i: ReportItem) => {
    if (!i.variant_id) return { key: "unmatched", label: t("reports.products.unmatched") };
    if (mode === "brand") return i.brand_name ? { key: `b:${i.brand_name}`, label: i.brand_name } : { key: "none", label: t("reports.products.noBrand") };
    const info = variants?.get(i.variant_id);
    if (mode === "category") return info?.category ? { key: `c:${info.category}`, label: info.category } : { key: "none", label: t("reports.products.noCategory") };
    return { key: info?.productId ?? i.variant_id, label: i.product_name ?? i.requested_text };
  };
  const rows = groupTotals(items, by);

  return (
    <div className="space-y-4">
      <FilterChips
        basePath="/reports"
        params={{ tab: "products" }}
        paramName="group"
        label={t("reports.products.groupLabel")}
        active={mode === "product" ? undefined : mode}
        allLabel={t("reports.products.product")}
        options={[
          { value: "brand", label: t("reports.products.brand") },
          { value: "category", label: t("reports.products.category") },
        ]}
      />
      {rows.length === 0 ? (
        <Card>
          <EmptyState icon={Package} title={t("reports.totals.emptyTitle")} description={t("reports.totals.emptyBody")} />
        </Card>
      ) : (
        <>
          {canViewProfit ? <p className="text-sm text-ink-muted">{t("reports.totals.rule")}</p> : null}
          <TotalsTable
            rows={rows}
            total={totals(items)}
            firstColumn={t(`reports.products.${mode}`)}
            caption={t("reports.products.caption")}
            canViewProfit={canViewProfit}
          />
        </>
      )}
    </div>
  );
}
