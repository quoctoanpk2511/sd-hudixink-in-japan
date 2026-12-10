import "server-only";
import type { Messages } from "@/i18n/messages";
import type { Translator } from "@/i18n/translate";
import type { createClient } from "@/lib/supabase/server";
import { toBatchReportInput, type ReportItemRow, type ReportSummaryRow, type ReportViewer } from "./report";

type Supabase = Awaited<ReturnType<typeof createClient>>;

const ITEM_COLUMNS =
  "id, so_number, line_no, customer_name, requested_text, qty, product_name, variant_label, variant_id, status, price_status, unit_price_vnd, revenue_vnd, unit_cost_jpy, unit_cost_vnd, unit_shipping_vnd, unit_packing_vnd, unit_other_vnd, total_cost_vnd, gross_profit_vnd, margin, needs_review, review_reason, note, is_complete";

export type LoadedBatchReport = {
  batch: { id: string; code: string; name: string | null; trackingNo: string | null; carrierName: string | null; courierName: string | null; handCarry: boolean; status: string };
  summary: ReportSummaryRow;
  items: ReportItemRow[];
};

/** Đọc dữ liệu báo cáo một đợt (RLS của người gọi áp dụng). null nếu không thấy đợt. */
export async function loadBatchReport(supabase: Supabase, batchId: string): Promise<LoadedBatchReport | null> {
  const [batchRes, summaryRes, itemsRes] = await Promise.all([
    supabase.from("batches").select("id, code, name, tracking_no, transport_mode, courier_name, status, carriers(name)").eq("id", batchId).maybeSingle(),
    supabase
      .from("v_batch_summary")
      .select("revenue_vnd, expected_revenue_vnd, total_cost_vnd, gross_profit_vnd, margin, needs_review_count")
      .eq("batch_id", batchId)
      .maybeSingle(),
    supabase.from("v_order_item_details").select(ITEM_COLUMNS).eq("batch_id", batchId).order("so_number").order("line_no"),
  ]);
  if (batchRes.error) throw batchRes.error;
  if (summaryRes.error) throw summaryRes.error;
  if (itemsRes.error) throw itemsRes.error;
  if (!batchRes.data) return null;
  const b = batchRes.data;
  return {
    batch: {
      id: b.id,
      code: b.code,
      name: b.name,
      trackingNo: b.tracking_no,
      status: b.status,
      carrierName: b.carriers?.name ?? null,
      courierName: b.courier_name,
      handCarry: b.transport_mode === "HAND_CARRY",
    },
    summary: summaryRes.data ?? {
      revenue_vnd: 0,
      expected_revenue_vnd: 0,
      total_cost_vnd: null,
      gross_profit_vnd: null,
      margin: null,
      needs_review_count: 0,
    },
    items: (itemsRes.data ?? []) as unknown as ReportItemRow[],
  };
}

export function buildReportInput(report: LoadedBatchReport, viewer: ReportViewer, t: Translator<Messages>) {
  return toBatchReportInput({
    batch: report.batch.handCarry
      ? {
          ...report.batch,
          carrierName: [t("enums.transportMode.HAND_CARRY"), report.batch.courierName].filter(Boolean).join(" · "),
        }
      : report.batch,
    summary: report.summary,
    items: report.items,
    viewer,
    t,
  });
}
