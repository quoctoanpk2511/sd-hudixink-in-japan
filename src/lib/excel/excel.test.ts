import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { MESSAGES } from "@/i18n/messages";
import { createTranslator } from "@/i18n/translate";
import { buildBatchReportWorkbook } from "./export-batch-report";
import { parseImportWorkbook } from "./parse-import";
import { parseLegacyBatchReport } from "./parse-legacy-report";
import { buildImportTemplate } from "./template";
import { workbookToArrayBuffer } from "./util";

async function load(buf: ArrayBuffer) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf);
  return wb;
}

describe("import template", () => {
  it("có 4 sheet, dòng ví dụ bị bỏ qua khi đọc lại", async () => {
    const buf = await buildImportTemplate();
    const wb = await load(buf);
    expect(wb.worksheets.map((w) => w.name)).toEqual(["Khach_hang", "Nha_cung_cap", "San_pham", "Don_hang"]);
    const r = await parseImportWorkbook(buf);
    expect(r.errors).toEqual([]);
    expect(r.customers).toEqual([]);
    expect(r.vendors).toEqual([]);
    expect(r.products).toEqual([]);
    expect(r.orders).toEqual([]);
  });

  it("cột giá vốn tham khảo ghi theo tiền tệ giá mua", async () => {
    const vnd = await load(await buildImportTemplate());
    expect(String(vnd.getWorksheet("San_pham")!.getCell("I1").value)).toBe("Giá vốn tham khảo (VND)");
    const jpy = await load(await buildImportTemplate({ costCurrency: "JPY" }));
    expect(String(jpy.getWorksheet("San_pham")!.getCell("I1").value)).toBe("Giá vốn tham khảo (JPY)");
  });

  it("tiêu đề giá vốn khác tiền tệ hiện hành thì bỏ giá vốn, báo một lỗi", async () => {
    const wb = await load(await buildImportTemplate({ costCurrency: "JPY" }));
    const p = wb.getWorksheet("San_pham")!;
    p.addRow(["Kem A", "", "", "cosmetics", "", "", "", "", 1980]);
    p.addRow(["Kem B", "", "", "cosmetics", "", "", "", "", 500]);
    const buf = await workbookToArrayBuffer(wb);
    const vnd = await parseImportWorkbook(buf, undefined, { costCurrency: "VND" });
    expect(vnd.products.map((x) => x.refCostJpy)).toEqual([null, null]);
    expect(vnd.errors).toHaveLength(1);
    expect(vnd.errors[0]).toMatchObject({ sheet: "San_pham", row: 1 });
    const jpy = await parseImportWorkbook(buf, undefined, { costCurrency: "JPY" });
    expect(jpy.products.map((x) => x.refCostJpy)).toEqual([1980, 500]);
    expect(jpy.errors).toEqual([]);
  });

  it("đọc sheet khách hàng, nhà cung cấp và cột người phụ trách", async () => {
    const wb = await load(await buildImportTemplate());
    const c = wb.getWorksheet("Khach_hang")!;
    c.addRow(["", "Hà Ly (Hằng)", "0901", "0901", "", "Người nhà", 15, "Hà Ly", "0901", "Việt Trì", "vip"]);
    c.addRow(["", "Su", "", "", "", "sỉ"]);
    c.addRow(["", "", "0902"]);
    c.addRow(["", "X", "", "", "", "vip"]);
    c.addRow(["", "Y", "", "", "", "", null, "Người nhận"]);
    const v = wb.getWorksheet("Nha_cung_cap")!;
    v.addRow(["", "Donki", "Cửa hàng", "", "Shibuya", "có"]);
    v.addRow(["", "Amazon", ""]);
    v.addRow(["", "Z", "chợ"]);
    wb.getWorksheet("Don_hang")!.addRow(["Su", "", "", "pocky", 2, "", "", "Diệu"]);
    const r = await parseImportWorkbook(await workbookToArrayBuffer(wb));
    expect(r.customers).toHaveLength(2);
    expect(r.customers[0]).toMatchObject({ name: "Hà Ly (Hằng)", groupCode: "family", markupPct: 15, address: "Việt Trì", note: "vip" });
    expect(r.customers[1]).toMatchObject({ name: "Su", groupCode: "wholesale", phone: null, address: null });
    expect(r.vendors).toEqual([
      expect.objectContaining({ name: "Donki", type: "store", taxFree: true, address: "Shibuya" }),
      expect.objectContaining({ name: "Amazon", type: "store", taxFree: false }),
    ]);
    expect(r.orders[0]).toMatchObject({ customer: "Su", owner: "Diệu" });
    expect(r.errors.map((e) => `${e.sheet}:${e.row}`).sort()).toEqual([
      "Khach_hang:5",
      "Khach_hang:6",
      "Khach_hang:7",
      "Nha_cung_cap:5",
    ]);
  });

  it("đọc đúng dữ liệu thêm vào mẫu", async () => {
    const wb = await load(await buildImportTemplate());
    wb.getWorksheet("San_pham")!.addRow(["Kem A", "クリームA", "BrandX", "cosmetics", "hộp", "50ml", 120, "4900000000001", 1500, "kem a; a cream ;"]);
    wb.getWorksheet("San_pham")!.addRow(["Kem B", null, null, "bogus"]);
    wb.getWorksheet("San_pham")!.addRow(["Kem C", null, null, "food", null, null, -3]);
    const o = wb.getWorksheet("Don_hang")!;
    o.addRow(["C0001", new Date(Date.UTC(2026, 11, 8)), "Facebook", "1 kem a", 2, "Kem A", "gấp"]);
    o.addRow(["Chị B", "09/12/2026", "", "serum", 1]);
    o.addRow(["Chị C", "", "", "serum", 0]);
    o.addRow(["", "", "", "serum", 1]);
    const r = await parseImportWorkbook(await workbookToArrayBuffer(wb));
    expect(r.products).toHaveLength(1);
    expect(r.products[0]).toMatchObject({
      nameVi: "Kem A",
      categoryCode: "cosmetics",
      variantLabel: "50ml",
      weightG: 120,
      refCostJpy: 1500,
      aliases: ["kem a", "a cream"],
    });
    expect(r.orders).toHaveLength(2);
    expect(r.orders[0]).toMatchObject({ customer: "C0001", orderDate: "2026-12-08", channel: "facebook", qty: 2, matchText: "Kem A", note: "gấp" });
    expect(r.orders[1]).toMatchObject({ orderDate: "2026-12-09", channel: "zalo", matchText: null });
    expect(r.errors.map((e) => `${e.sheet}:${e.row}`).sort()).toEqual(["Don_hang:5", "Don_hang:6", "San_pham:4", "San_pham:5"]);
  });

  it("file hỏng / thiếu sheet -> lỗi, không ném", async () => {
    const bad = await parseImportWorkbook(new TextEncoder().encode("not xlsx").buffer as ArrayBuffer);
    expect(bad.errors.length).toBe(1);
    const wb = new ExcelJS.Workbook();
    wb.addWorksheet("Khac");
    const r = await parseImportWorkbook(await workbookToArrayBuffer(wb));
    expect(r.errors[0].message).toMatch(/San_pham/);
  });
});

function buildFakeLegacy(): Promise<ArrayBuffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Báo Cáo Đợt 7");
  ws.getCell("A1").value = "BÁO CÁO DOANH THU & LỢI NHUẬN — ĐỢT 7";
  ws.getRow(9).values = [
    "STT", "Đợt", "Khách hàng", "Sản phẩm khách đặt", "SL", "Sản phẩm đối chiếu trong bảng giá",
    "Giá bán/đv (kVND)", "Doanh thu (kVND)", "Giá vốn/đv (kVND)", "Cước/đv (kVND)", "Đóng gói/đv (kVND)",
    "Tổng chi phí (kVND)", "Lợi nhuận gộp (kVND)", "Biên LN", "Đối chiếu / ghi chú",
  ];
  ws.getRow(10).values = [1, 7, "Khách A", "1 kem x", 2, "Kem X 50g", 300, { formula: "E10*G10", result: 600 }, 100, 10, 10, 240, 360, 0.6, ""];
  ws.getRow(11).values = [2, 7, "Khách B", "serum y", 1, null, null, null, null, null, null, null, null, null, "Cần XÁC NHẬN loại"];
  ws.getRow(12).values = [3, 7, "Khách B", "mặt nạ", "n/a", "Mặt nạ", null];
  ws.getRow(13).values = ["TỔNG", null, null, null, 3];
  return workbookToArrayBuffer(wb);
}

describe("parseLegacyBatchReport", () => {
  it("đọc đúng bố cục, bỏ dòng tổng / SL không phải số", async () => {
    const r = await parseLegacyBatchReport(await buildFakeLegacy());
    expect(r.batchLabel).toBe("Đợt 7");
    expect(r.lines).toEqual([
      { customerName: "Khách A", requestedText: "1 kem x", qty: 2, matchedProductName: "Kem X 50g", note: null, needsReview: false },
      { customerName: "Khách B", requestedText: "serum y", qty: 1, matchedProductName: null, note: "Cần XÁC NHẬN loại", needsReview: true },
    ]);
  });
  it("không có hàng tiêu đề -> lỗi", async () => {
    const wb = new ExcelJS.Workbook();
    wb.addWorksheet("x").getCell("A1").value = "hello";
    const r = await parseLegacyBatchReport(await workbookToArrayBuffer(wb));
    expect(r.lines).toEqual([]);
    expect(r.errors.length).toBe(1);
  });
});

const REAL = path.resolve(__dirname, "../../../data/private/report-batch-1.xlsx");
describe("báo cáo thật (riêng tư)", () => {
  it.skipIf(!existsSync(REAL))("parse ra 20 dòng, 10 dòng cần xác nhận", async () => {
    const b = readFileSync(REAL);
    const ab = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
    const r = await parseLegacyBatchReport(ab);
    expect(r.errors).toEqual([]);
    expect(r.lines).toHaveLength(20);
    expect(r.lines.filter((l) => l.needsReview)).toHaveLength(10);
  });
});

describe("buildBatchReportWorkbook", () => {
  const lines = [
    {
      customerName: "Khách A", requestedText: "1 kem x", qty: 2, matchedProductName: "Kem X",
      unitPriceVnd: 455000, revenueVnd: 910000, unitCostVnd: 336600, unitShippingVnd: 30000, unitPackingVnd: 10000,
      totalCostVnd: 753200, grossProfitVnd: 156800, margin: 0.1723, note: null,
    },
    { customerName: "Khách B", requestedText: "serum", qty: 1, note: "XÁC NHẬN loại" },
  ];

  it("có LN: đọc lại thấy đúng số và định dạng VND", async () => {
    const buf = await buildBatchReportWorkbook({
      batch: { label: "Đợt 1", code: "BT-01" },
      summary: { revenueVnd: 910000, costVnd: 753200, profitVnd: 156800, margin: 0.1723, needsReviewCount: 1 },
      lines,
    });
    const ws = (await load(buf)).worksheets[0];
    expect(ws.getCell("A5").value).toBe(910000);
    expect(ws.getCell("A5").numFmt).toContain("₫");
    expect(ws.getCell("A4").value).toBe("Doanh thu");
    const header = ws.getRow(7).values as unknown[];
    expect(header.slice(1)).toContain("LN gộp");
    expect(header.slice(1)).toContain("Giá vốn/đv");
    const col = (h: string) => (header as string[]).indexOf(h);
    expect(ws.getRow(8).getCell(col("Doanh thu")).value).toBe(910000);
    expect(ws.getRow(8).getCell(col("LN gộp")).value).toBe(156800);
    expect(ws.getRow(8).getCell(col("Biên LN")).value).toBeCloseTo(0.1723);
    expect(ws.getRow(9).getCell(col("LN gộp")).value).toBeNull();
    expect(ws.getRow(9).getCell(col("Ghi chú")).value).toBe("XÁC NHẬN loại");
  });

  it("không có quyền xem LN: bỏ cột chi phí / LN và KPI tương ứng", async () => {
    const buf = await buildBatchReportWorkbook({
      batch: { label: "Đợt 1" },
      summary: { revenueVnd: 910000, needsReviewCount: 1 },
      lines: lines.map((l) => ({ customerName: l.customerName, requestedText: l.requestedText, qty: l.qty, revenueVnd: l.revenueVnd ?? null, unitPriceVnd: l.unitPriceVnd ?? null })),
    });
    const ws = (await load(buf)).worksheets[0];
    const header = (ws.getRow(7).values as string[]).slice(1);
    expect(header).not.toContain("LN gộp");
    expect(header).not.toContain("Tổng chi phí");
    expect(header).toContain("Doanh thu");
    const kpiLabels = [1, 3].map((c) => ws.getCell(4, c).value);
    expect(kpiLabels).toEqual(["Doanh thu", "Dòng cần xác nhận"]);
  });

  it("xuất theo ngôn ngữ truyền vào; mặc định tiếng Việt vẫn đọc lại được bằng parseLegacyBatchReport", async () => {
    const input = {
      batch: { label: "Đợt 1", code: "BT-01" },
      summary: { revenueVnd: 910000, needsReviewCount: 1 },
      lines,
    };
    const en = (await load(await buildBatchReportWorkbook(input, createTranslator(MESSAGES.en)))).worksheets[0];
    expect(en.getCell("A4").value).toBe("Revenue");
    expect((en.getRow(7).values as string[]).slice(1)).toContain("Customer");
    expect(en.getCell(2, 1).value).toBe("Shipment: BT-01");

    const legacy = await parseLegacyBatchReport(await buildBatchReportWorkbook(input));
    expect(legacy.errors).toEqual([]);
    expect(legacy.lines).toHaveLength(2);
    expect(legacy.lines[1].needsReview).toBe(true);
  });
});
