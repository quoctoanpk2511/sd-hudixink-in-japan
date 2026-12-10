import type { BatchReportInput, BatchReportLine } from "@/lib/excel/export-batch-report";
import type { Messages } from "@/i18n/messages";
import type { Translator } from "@/i18n/translate";
import { isGoneStatus } from "@/lib/order-status";

type T = Translator<Messages>;

/** Các cột của v_order_item_details dùng cho báo cáo đợt. */
export type ReportItemRow = {
  id: string;
  so_number: string;
  line_no: number;
  customer_name: string | null;
  requested_text: string;
  qty: number;
  product_name: string | null;
  variant_label: string | null;
  variant_id: string | null;
  status: string;
  price_status: string;
  unit_price_vnd: number | null;
  revenue_vnd: number | null;
  unit_cost_jpy: number | null;
  unit_cost_vnd: number | null;
  unit_shipping_vnd: number | null;
  unit_packing_vnd: number | null;
  unit_other_vnd: number | null;
  total_cost_vnd: number | null;
  gross_profit_vnd: number | null;
  margin: number | null;
  needs_review: boolean;
  review_reason: string | null;
  note: string | null;
  is_complete: boolean | null;
};

/** Các cột của v_batch_summary dùng cho báo cáo đợt. */
export type ReportSummaryRow = {
  revenue_vnd: number | null;
  expected_revenue_vnd: number | null;
  total_cost_vnd: number | null;
  gross_profit_vnd: number | null;
  margin: number | null;
  needs_review_count: number | null;
};

export type ReportViewer = { canViewCost: boolean; canViewProfit: boolean };

export type ReportBatchInfo = {
  code: string;
  name: string | null;
  trackingNo: string | null;
  carrierName: string | null;
};

/** Tên hiển thị của sản phẩm đối chiếu (tên + biến thể), null nếu chưa khớp. */
export function matchedProductName(row: Pick<ReportItemRow, "product_name" | "variant_label">): string | null {
  if (!row.product_name) return null;
  return row.variant_label ? `${row.product_name} (${row.variant_label})` : row.product_name;
}

/**
 * Lý do dòng chưa đủ dữ liệu để tính lợi nhuận (theo ngôn ngữ của `t`).
 * Chi phí chỉ được báo thiếu khi người xem có quyền xem giá vốn (nếu không, RLS làm chúng NULL giả).
 */
export function missingReasons(row: ReportItemRow, viewer: Pick<ReportViewer, "canViewCost">, t: T): string[] {
  const out: string[] = [];
  if (row.variant_id == null) out.push(t("batches.reason.noVariant"));
  if (row.price_status === "REJECTED") out.push(t("batches.reason.rejected"));
  // Theo price_status, không theo unit_price_vnd: giá là NULL cả khi người xem thiếu finance.view_price.
  else if (row.price_status === "NOT_PRICED") out.push(t("batches.reason.notPriced"));
  else if (row.price_status === "QUOTED") out.push(t("batches.reason.quoted"));
  else if (row.price_status !== "ACCEPTED") out.push(t("batches.reason.notAccepted"));
  if (viewer.canViewCost) {
    if (row.unit_cost_jpy == null) out.push(t("batches.reason.noCost"));
    if (row.unit_shipping_vnd == null) out.push(t("batches.reason.noFreight"));
    if (row.unit_packing_vnd == null) out.push(t("batches.reason.noPacking"));
  }
  return out;
}

/** Cột ghi chú: dòng cần xác nhận (tiền tố "XÁC NHẬN" ở bản VI), lý do thiếu, ghi chú gốc. */
export function lineNote(row: ReportItemRow, viewer: Pick<ReportViewer, "canViewCost">, t: T): string | null {
  const parts: string[] = [];
  if (row.needs_review) parts.push(`${t("batches.reason.reviewPrefix")}: ${row.review_reason?.trim() || t("batches.reason.reviewFallback")}`);
  if (!row.is_complete) parts.push(...missingReasons(row, viewer, t));
  if (row.note?.trim()) parts.push(row.note.trim());
  return parts.length ? parts.join("; ") : null;
}

/** Dòng được liệt kê trong báo cáo: bỏ dòng đã huỷ và dòng đã chuyển sang khách khác (dòng mới của khách kia nằm cùng đợt). */
export function isReportLine(row: Pick<ReportItemRow, "status">): boolean {
  return !isGoneStatus(row.status);
}

export function toReportLine(row: ReportItemRow, viewer: ReportViewer, t: T): BatchReportLine {
  const cost = viewer.canViewCost;
  // Hệ thống gộp "chi phí khác" (hải quan...) vào cột đóng gói/đv để tổng chi phí vẫn khớp.
  const packing = cost && row.unit_packing_vnd != null ? row.unit_packing_vnd + (row.unit_other_vnd ?? 0) : null;
  return {
    customerName: row.customer_name ?? "—",
    requestedText: row.requested_text,
    qty: row.qty,
    matchedProductName: matchedProductName(row),
    unitPriceVnd: row.unit_price_vnd,
    revenueVnd: row.revenue_vnd,
    unitCostVnd: cost ? row.unit_cost_vnd : null,
    unitShippingVnd: cost ? row.unit_shipping_vnd : null,
    unitPackingVnd: packing,
    totalCostVnd: cost ? row.total_cost_vnd : null,
    grossProfitVnd: viewer.canViewProfit ? row.gross_profit_vnd : null,
    margin: viewer.canViewProfit ? row.margin : null,
    note: lineNote(row, viewer, t),
    needsReview: row.needs_review,
  };
}

export function toBatchReportInput(args: {
  batch: ReportBatchInfo;
  summary: ReportSummaryRow;
  items: ReportItemRow[];
  viewer: ReportViewer;
  generatedAt?: Date;
  t: T;
}): BatchReportInput {
  const { batch, summary, items, viewer, t } = args;
  const lines = items.filter(isReportLine).map((r) => toReportLine(r, viewer, t));
  return {
    batch: {
      label: batch.name?.trim() || batch.code,
      code: batch.code,
      carrierName: batch.carrierName,
      trackingNo: batch.trackingNo,
    },
    summary: {
      revenueVnd: summary.revenue_vnd,
      costVnd: viewer.canViewCost ? summary.total_cost_vnd : null,
      profitVnd: viewer.canViewProfit ? summary.gross_profit_vnd : null,
      margin: viewer.canViewProfit ? summary.margin : null,
      needsReviewCount: summary.needs_review_count ?? 0,
    },
    lines,
    generatedAt: args.generatedAt,
  };
}
