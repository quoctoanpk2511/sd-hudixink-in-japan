import { NextResponse } from "next/server";
import { can, PermissionError, requirePermission } from "@/lib/auth";
import { buildBatchReportWorkbook } from "@/lib/excel/export-batch-report";
import { createClient } from "@/lib/supabase/server";
import { buildReportInput, loadBatchReport } from "../../_lib/load-report";
import { id as idSchema } from "@/lib/schemas/common";

const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

function fail(status: number, error: string) {
  return NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}

/** Xuất báo cáo đợt ra .xlsx. Tự kiểm tra đăng nhập (redirect /login) và quyền report.revenue. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  let user;
  try {
    user = await requirePermission("report.revenue");
  } catch (e) {
    if (e instanceof PermissionError) return fail(403, "Bạn không có quyền xuất báo cáo.");
    throw e; // redirect của Next (chưa đăng nhập) được ném lại
  }

  const { id } = await ctx.params;
  if (!idSchema().safeParse(id).success) return fail(404, "Không tìm thấy đợt.");

  const supabase = await createClient();
  const report = await loadBatchReport(supabase, id);
  if (!report) return fail(404, "Không tìm thấy đợt.");

  const input = buildReportInput(report, {
    canViewCost: can(user, "finance.view_cost"),
    canViewProfit: can(user, "finance.view_profit"),
  });
  const buf = await buildBatchReportWorkbook(input);
  const safeCode = report.batch.code.replace(/[^A-Za-z0-9._-]/g, "_");

  return new NextResponse(buf, {
    headers: {
      "Content-Type": XLSX,
      "Content-Disposition": `attachment; filename="bao-cao-${safeCode}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
