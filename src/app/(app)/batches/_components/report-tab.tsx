import { Download } from "lucide-react";
import { AccessDenied } from "@/components/layout/access-denied";
import { Alert } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { StatCard } from "@/components/ui/stat-card";
import { Table, TBody, TCell, THead, THeadCell, TRow } from "@/components/ui/table";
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
  const supabase = await createClient();
  const report = await loadBatchReport(supabase, batch.id);
  if (!report) return <AccessDenied />;

  const { summary } = report;
  const items = report.items.filter(isReportLine);
  const viewer = { canViewCost, canViewProfit };
  const needsReview = summary.needs_review_count ?? 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-muted">Số liệu lấy từ dữ liệu hiện tại; dòng thiếu dữ liệu không được ước đoán.</p>
        <a
          href={`/batches/${batch.id}/export`}
          download
          className={cn(buttonVariants({ variant: "outline" }), "w-full sm:w-auto")}
        >
          <Download aria-hidden="true" />
          Xuất Excel
        </a>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Doanh thu" value={formatVND(summary.revenue_vnd)} tone="ai" hint="Dòng khách đã đồng ý giá" />
        <StatCard label="Doanh thu dự kiến" value={formatVND(summary.expected_revenue_vnd)} hint="Dòng đã báo giá, chờ khách" />
        <StatCard
          label="Chi phí dòng đủ dữ liệu"
          value={canViewCost ? formatVND(summary.total_cost_vnd) : "—"}
          hint={canViewCost ? undefined : "Cần quyền xem giá vốn"}
        />
        <StatCard
          label="LN gộp"
          value={canViewProfit ? formatVND(summary.gross_profit_vnd) : "—"}
          tone="matcha"
          hint={canViewProfit ? undefined : "Cần quyền xem lợi nhuận"}
        />
        <StatCard label="Biên LN" value={canViewProfit ? formatPercent(summary.margin) : "—"} tone="matcha" />
        <StatCard
          label="Dòng cần xác nhận"
          value={needsReview}
          tone={needsReview > 0 ? "yamabuki" : "neutral"}
          hint={needsReview > 0 ? "Thiếu dữ liệu hoặc cần kiểm tra" : undefined}
        />
      </div>

      {items.length === 0 ? (
        <Alert variant="info">Đợt chưa có dòng hàng để báo cáo.</Alert>
      ) : (
        <Table caption={`Báo cáo chi tiết đợt ${batch.code}`}>
          <THead>
            <tr>
              <THeadCell align="right">STT</THeadCell>
              <THeadCell>Khách hàng</THeadCell>
              <THeadCell>Sản phẩm khách đặt</THeadCell>
              <THeadCell align="right">SL</THeadCell>
              <THeadCell>Sản phẩm đối chiếu</THeadCell>
              <THeadCell align="right">Giá bán/đv</THeadCell>
              <THeadCell align="right">Doanh thu</THeadCell>
              {canViewCost ? (
                <>
                  <THeadCell align="right">Giá vốn/đv</THeadCell>
                  <THeadCell align="right">Cước/đv</THeadCell>
                  <THeadCell align="right">Đóng gói/đv</THeadCell>
                  <THeadCell align="right">Tổng chi phí</THeadCell>
                </>
              ) : null}
              {canViewProfit ? (
                <>
                  <THeadCell align="right">LN gộp</THeadCell>
                  <THeadCell align="right">Biên LN</THeadCell>
                </>
              ) : null}
              <THeadCell>Ghi chú / lý do thiếu</THeadCell>
            </tr>
          </THead>
          <TBody>
            {items.map((r, idx) => {
              const note = lineNote(r, viewer);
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
