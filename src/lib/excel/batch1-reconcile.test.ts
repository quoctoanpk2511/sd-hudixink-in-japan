/**
 * Tiêu chí hoàn thành Giai đoạn 1 (PLAN §9): nhập lại dữ liệu Đợt 1 và ra đúng số liệu như
 * `report-batch-1.xlsx` (sau khi đổi kVND sang VND).
 *
 * Đọc từng dòng của báo cáo cũ (giá bán, giá vốn, cước, đóng gói theo kVND), đưa qua đúng công thức
 * của app (`lineFinancials`, `batchSummary`, khớp view SQL nhờ db-check) rồi so với số Excel đã tính.
 * File thật nằm trong data/private (không commit), nên test tự bỏ qua khi không có file.
 */
import { existsSync } from "node:fs";
import path from "node:path";
import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { batchSummary, lineFinancials, type BatchLineInput } from "@/lib/finance";

const REAL = path.resolve(__dirname, "../../../data/private/report-batch-1.xlsx");

/** Tỷ giá giả định để giá vốn VND quy về JPY nguyên: ¥ × 100 = VND (mọi giá vốn trong file là bội 1.000 ₫). */
const FX = 100;

type Row = {
  qty: number;
  price: number | null;
  cost: number | null;
  shipping: number | null;
  packing: number | null;
  note: string;
  excelRevenue: number | null;
  excelTotalCost: number | null;
  excelProfit: number | null;
};

const kvnd = (v: number | null) => (v == null ? null : Math.round(v * 1000));

function num(cell: ExcelJS.Cell): number | null {
  const v = cell.value;
  if (typeof v === "number") return v;
  if (v && typeof v === "object" && "result" in v && typeof v.result === "number") return v.result;
  return null;
}

async function readReport(file: string) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(file);
  const ws = wb.worksheets[0];
  // Cột theo tiêu đề hàng 9: E SL, G giá bán, H doanh thu, I giá vốn, J cước, K đóng gói, L tổng CP, M LN, O ghi chú.
  const rows: Row[] = [];
  for (let r = 10; r <= 29; r++) {
    const row = ws.getRow(r);
    rows.push({
      qty: num(row.getCell("E"))!,
      price: kvnd(num(row.getCell("G"))),
      cost: kvnd(num(row.getCell("I"))),
      shipping: kvnd(num(row.getCell("J"))),
      packing: kvnd(num(row.getCell("K"))),
      note: row.getCell("O").text ?? "",
      excelRevenue: kvnd(num(row.getCell("H"))),
      excelTotalCost: kvnd(num(row.getCell("L"))),
      excelProfit: kvnd(num(row.getCell("M"))),
    });
  }
  const kpi = ws.getRow(5);
  return {
    rows,
    revenue: kvnd(num(kpi.getCell("B")))!,
    cost: kvnd(num(kpi.getCell("E")))!,
    profit: kvnd(num(kpi.getCell("H")))!,
    margin: num(kpi.getCell("K"))!,
    needsReview: num(kpi.getCell("N"))!,
  };
}

/** Dòng có giá bán = khách đã đồng ý giá; dòng ghi "XÁC NHẬN" = cờ cần xác nhận. */
function toLine(r: Row): BatchLineInput {
  if (r.cost != null) expect(r.cost % FX).toBe(0);
  return {
    qty: r.qty,
    unitPrice: r.price,
    unitCostJpy: r.cost == null ? null : r.cost / FX,
    fxRate: r.cost == null ? null : FX,
    unitShipping: r.shipping,
    unitPacking: r.packing,
    priceStatus: r.price == null ? "NOT_PRICED" : "ACCEPTED",
    status: "PURCHASED",
    needsReview: r.note.includes("XÁC NHẬN"),
  };
}

describe("đối chiếu Đợt 1 với report-batch-1.xlsx (riêng tư)", () => {
  it.skipIf(!existsSync(REAL))("từng dòng: doanh thu, tổng chi phí, LN gộp khớp Excel × 1.000", async () => {
    const { rows } = await readReport(REAL);
    expect(rows).toHaveLength(20);
    for (const [i, r] of rows.entries()) {
      const f = lineFinancials(toLine(r));
      const at = `dòng STT ${i + 1}`;
      expect(f.revenue, at).toBe(r.excelRevenue);
      expect(f.isComplete ? f.totalCost : null, at).toBe(r.excelTotalCost);
      expect(f.grossProfit, at).toBe(r.excelProfit);
    }
  });

  it.skipIf(!existsSync(REAL))("tổng đợt: doanh thu, chi phí, LN, biên LN, số dòng cần xác nhận", async () => {
    const report = await readReport(REAL);
    for (const k of ["revenue", "cost", "profit", "margin", "needsReview"] as const) {
      expect(report[k], `ô KPI ${k} đọc được`).toBeGreaterThan(0);
    }
    const s = batchSummary(report.rows.map(toLine));
    expect(s.revenue).toBe(report.revenue); // 49.989.000 ₫
    expect(s.cost).toBe(report.cost); // 37.053.750 ₫
    expect(s.profit).toBe(report.profit); // 10.885.250 ₫
    expect(s.margin).toBeCloseTo(report.margin, 4); // 22,71%
    expect(s.needsReviewCount).toBe(report.needsReview); // 10
  });
});
