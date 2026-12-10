import { CalendarDays } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { getT } from "@/i18n/server";
import { formatVND } from "@/lib/format";
import { todayISO } from "../../orders/_lib/order-logic";
import { loadReportItems } from "../_lib/load-items";
import { lastMonths, monthKey, monthTotals, totals } from "../_lib/profit";
import { TotalsTable } from "./totals-table";

export async function MonthsTab({ canViewPrice, canViewProfit }: { canViewPrice: boolean; canViewProfit: boolean }) {
  const t = await getT();
  if (!canViewPrice) return <Alert variant="info">{t("reports.totals.needPrice")}</Alert>;
  const items = await loadReportItems();
  const rows = monthTotals(items);
  if (rows.length === 0) {
    return (
      <Card>
        <EmptyState icon={CalendarDays} title={t("reports.totals.emptyTitle")} description={t("reports.totals.emptyBody")} />
      </Card>
    );
  }
  const months = lastMonths(rows, monthKey(todayISO()));
  const max = Math.max(...months.map((m) => m.revenue));

  return (
    <div className="space-y-4">
      {max > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("reports.months.chartTitle")}</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2">
              {months.map((m) => (
                <li key={m.key} className="flex items-center gap-3 text-sm">
                  <span className="w-16 shrink-0 text-xs text-ink-muted tabular-nums">{m.label}</span>
                  <span aria-hidden="true" className="h-4 min-w-0 flex-1 border-l border-line-strong">
                    <span className="block h-full rounded-r-sm bg-primary" style={{ width: `${(m.revenue / max) * 100}%` }} />
                  </span>
                  <span className="w-28 shrink-0 text-right tabular-nums">{formatVND(m.revenue)}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}
      <p className="text-sm text-ink-muted">
        {t("reports.months.rule")} {canViewProfit ? t("reports.totals.rule") : null}
      </p>
      <TotalsTable rows={rows} total={totals(items)} firstColumn={t("reports.months.month")} caption={t("reports.months.caption")} canViewProfit={canViewProfit} />
    </div>
  );
}
