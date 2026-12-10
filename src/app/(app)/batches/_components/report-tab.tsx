import { Download } from "lucide-react";
import { AccessDenied } from "@/components/layout/access-denied";
import { Alert } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { StatCard } from "@/components/ui/stat-card";
import { Table, TBody, TCell, THead, THeadCell, TRow } from "@/components/ui/table";
import { getT } from "@/i18n/server";
import { formatPercent, formatVND } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { loadBatchReport } from "../_lib/load-report";
import { isReportLine, lineNote, matchedProductName } from "../_lib/report";
import type { BatchRow } from "../_lib/queries";

export async function ReportTab({
  batch,
  canViewCost,
  canViewProfit,
}: {
  batch: BatchRow;
  canViewCost: boolean;
  canViewProfit: boolean;
}) {
  const [supabase, t] = await Promise.all([createClient(), getT()]);
  const report = await loadBatchReport(supabase, batch.id);
  if (!report) return <AccessDenied />;

  const { summary } = report;
  const items = report.items.filter(isReportLine);
  const viewer = { canViewCost, canViewProfit };
  const needsReview = summary.needs_review_count ?? 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-muted">{t("batches.report.hint")}</p>
        <a
          href={`/batches/${batch.id}/export`}
          download
          className={cn(buttonVariants({ variant: "outline" }), "w-full sm:w-auto")}
        >
          <Download aria-hidden="true" />
          {t("batches.report.export")}
        </a>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        <StatCard
          label={t("term.revenue")}
          value={formatVND(summary.revenue_vnd)}
          tone="ai"
          hint={t("batches.report.revenueHint")}
        />
        <StatCard
          label={t("batches.report.expected")}
          value={formatVND(summary.expected_revenue_vnd)}
          hint={t("batches.report.expectedHint")}
        />
        <StatCard
          label={t("batches.report.costFull")}
          value={canViewCost ? formatVND(summary.total_cost_vnd) : "—"}
          hint={canViewCost ? undefined : t("batches.report.needCost")}
        />
        <StatCard
          label={t("term.grossMargin")}
          value={canViewProfit ? formatVND(summary.gross_profit_vnd) : "—"}
          tone="matcha"
          hint={canViewProfit ? undefined : t("batches.report.needProfit")}
        />
        <StatCard label={t("batches.report.marginPct")} value={canViewProfit ? formatPercent(summary.margin) : "—"} tone="matcha" />
        <StatCard
          label={t("batches.report.review")}
          value={needsReview}
          tone={needsReview > 0 ? "yamabuki" : "neutral"}
          hint={needsReview > 0 ? t("batches.report.reviewHint") : undefined}
        />
      </div>

      {items.length === 0 ? (
        <Alert variant="info">{t("batches.report.empty")}</Alert>
      ) : (
        <Table caption={t("batches.report.caption", { code: batch.code })}>
          <THead>
            <tr>
              <THeadCell align="right">{t("batches.report.colNo")}</THeadCell>
              <THeadCell>{t("term.customer")}</THeadCell>
              <THeadCell>{t("batches.report.colRequested")}</THeadCell>
              <THeadCell align="right">{t("batches.report.colQty")}</THeadCell>
              <THeadCell>{t("batches.report.colMatched")}</THeadCell>
              <THeadCell align="right">{t("batches.report.colUnitPrice")}</THeadCell>
              <THeadCell align="right">{t("term.revenue")}</THeadCell>
              {canViewCost ? (
                <>
                  <THeadCell align="right">{t("term.unitCost")}</THeadCell>
                  <THeadCell align="right">{t("batches.report.colFreight")}</THeadCell>
                  <THeadCell align="right">{t("batches.report.colPacking")}</THeadCell>
                  <THeadCell align="right">{t("batches.report.colTotalCost")}</THeadCell>
                </>
              ) : null}
              {canViewProfit ? (
                <>
                  <THeadCell align="right">{t("term.grossMargin")}</THeadCell>
                  <THeadCell align="right">{t("batches.report.marginPct")}</THeadCell>
                </>
              ) : null}
              <THeadCell>{t("batches.report.colNote")}</THeadCell>
            </tr>
          </THead>
          <TBody>
            {items.map((r, idx) => {
              const note = lineNote(r, viewer, t);
              const packing = r.unit_packing_vnd != null ? r.unit_packing_vnd + (r.unit_other_vnd ?? 0) : null;
              return (
                <TRow key={r.id} className={r.needs_review || !r.is_complete ? "bg-yamabuki-soft/40" : undefined}>
                  <TCell align="right">{idx + 1}</TCell>
                  <TCell className="whitespace-nowrap">{r.customer_name ?? "—"}</TCell>
                  <TCell className="min-w-56">{r.requested_text}</TCell>
                  <TCell align="right">{r.qty}</TCell>
                  <TCell className="min-w-56">{matchedProductName(r) ?? <span className="text-ink-muted">—</span>}</TCell>
                  <TCell align="right">{formatVND(r.unit_price_vnd)}</TCell>
                  <TCell align="right">{formatVND(r.revenue_vnd)}</TCell>
                  {canViewCost ? (
                    <>
                      <TCell align="right">{formatVND(r.unit_cost_vnd)}</TCell>
                      <TCell align="right">{formatVND(r.unit_shipping_vnd)}</TCell>
                      <TCell align="right">{formatVND(packing)}</TCell>
                      <TCell align="right">{formatVND(r.total_cost_vnd)}</TCell>
                    </>
                  ) : null}
                  {canViewProfit ? (
                    <>
                      <TCell align="right">{formatVND(r.gross_profit_vnd)}</TCell>
                      <TCell align="right">{formatPercent(r.margin)}</TCell>
                    </>
                  ) : null}
                  <TCell className="min-w-64 text-xs text-ink-muted">{note ?? ""}</TCell>
                </TRow>
              );
            })}
          </TBody>
        </Table>
      )}
    </div>
  );
}
