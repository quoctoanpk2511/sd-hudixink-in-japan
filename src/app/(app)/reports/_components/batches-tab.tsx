import Link from "next/link";
import { Package } from "lucide-react";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusBadge } from "@/components/ui/status-badge";
import { Table, TBody, TCell, THead, THeadCell, TRow } from "@/components/ui/table";
import { formatPercent, formatVND } from "@/lib/format";
import { getT } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { batchStatusTone } from "../../batches/_lib/meta";

export async function BatchesTab({ canViewCost, canViewProfit }: { canViewCost: boolean; canViewProfit: boolean }) {
  const t = await getT();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("v_batch_summary")
    .select("batch_id, code, name, status, line_count, revenue_vnd, expected_revenue_vnd, total_cost_vnd, gross_profit_vnd, margin, needs_review_count")
    .order("code", { ascending: false })
    .limit(200);
  if (error) throw error;
  const rows = data ?? [];

  if (rows.length === 0) {
    return (
      <Card>
        <EmptyState icon={Package} title={t("reports.batches.emptyTitle")} description={t("reports.batches.emptyBody")} />
      </Card>
    );
  }

  return (
    <Table caption={t("reports.batches.caption")}>
      <THead>
        <tr>
          <THeadCell>{t("reports.batches.colBatch")}</THeadCell>
          <THeadCell>{t("reports.batches.colStatus")}</THeadCell>
          <THeadCell align="right">{t("reports.batches.colItems")}</THeadCell>
          <THeadCell align="right">{t("reports.batches.colRevenue")}</THeadCell>
          <THeadCell align="right">{t("reports.batches.colExpected")}</THeadCell>
          {canViewCost ? <THeadCell align="right">{t("reports.batches.colCost")}</THeadCell> : null}
          {canViewProfit ? (
            <>
              <THeadCell align="right">{t("reports.batches.colProfit")}</THeadCell>
              <THeadCell align="right">{t("reports.batches.colMargin")}</THeadCell>
            </>
          ) : null}
          <THeadCell align="right">{t("reports.batches.colNeedsReview")}</THeadCell>
        </tr>
      </THead>
      <TBody>
        {rows.map((r) => (
          <TRow key={r.batch_id}>
            <TCell>
              <Link
                href={`/batches/${r.batch_id}?tab=report`}
                className="inline-flex min-h-11 flex-col justify-center text-primary underline-offset-4 hover:underline"
                aria-label={t("reports.batches.viewReport", { code: r.code })}
              >
                <span className="font-medium">{r.code}</span>
                {r.name ? <span className="text-xs text-ink-muted">{r.name}</span> : null}
              </Link>
            </TCell>
            <TCell>
              <StatusBadge tone={batchStatusTone(r.status)} label={t(`enums.batchStatus.${r.status}` as "enums.batchStatus.CLOSED")} />
            </TCell>
            <TCell align="right">{r.line_count ?? 0}</TCell>
            <TCell align="right">{formatVND(r.revenue_vnd)}</TCell>
            <TCell align="right">{formatVND(r.expected_revenue_vnd)}</TCell>
            {canViewCost ? <TCell align="right">{formatVND(r.total_cost_vnd)}</TCell> : null}
            {canViewProfit ? (
              <>
                <TCell align="right">{formatVND(r.gross_profit_vnd)}</TCell>
                <TCell align="right">{formatPercent(r.margin)}</TCell>
              </>
            ) : null}
            <TCell align="right">{r.needs_review_count ?? 0}</TCell>
          </TRow>
        ))}
      </TBody>
    </Table>
  );
}
