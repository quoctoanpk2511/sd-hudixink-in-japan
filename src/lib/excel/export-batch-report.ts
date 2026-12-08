import ExcelJS from "exceljs";
import { workbookToArrayBuffer } from "./util";

/** Tiền VND đầy đủ, không dùng kVND. */
export const VND_FORMAT = '#,##0 "₫"';
const PCT_FORMAT = "0.0%";

export type BatchReportLine = {
  /** Mặc định = thứ tự dòng. */
  stt?: number;
  batchLabel?: string;
  customerName: string;
  requestedText: string;
  qty: number;
  matchedProductName?: string | null;
  unitPriceVnd?: number | null;
  revenueVnd?: number | null;
  /** Nhóm chi phí / LN: null hoặc undefined -> để trống. */
  unitCostVnd?: number | null;
  unitShippingVnd?: number | null;
  unitPackingVnd?: number | null;
  totalCostVnd?: number | null;
  grossProfitVnd?: number | null;
  /** Tỷ lệ 0..1. */
  margin?: number | null;
  note?: string | null;
};

export type BatchReportInput = {
  batch: { label: string; code?: string | null; carrierName?: string | null; trackingNo?: string | null };
  summary: {
    revenueVnd: number | null;
    /** Chi phí trên dòng đủ dữ liệu; null -> bỏ KPI. */
    costVnd?: number | null;
    profitVnd?: number | null;
    margin?: number | null;
    needsReviewCount: number;
  };
  lines: BatchReportLine[];
  generatedAt?: Date;
};

type Col = {
  header: string;
  width: number;
  value: (l: BatchReportLine, i: number) => string | number | null;
  fmt?: string;
  group?: "cost" | "profit";
};

const COLS: Col[] = [
  { header: "STT", width: 6, value: (l, i) => l.stt ?? i + 1 },
  { header: "Đợt", width: 10, value: (l) => l.batchLabel ?? null },
  { header: "Khách hàng", width: 20, value: (l) => l.customerName },
  { header: "Sản phẩm khách đặt", width: 34, value: (l) => l.requestedText },
  { header: "SL", width: 6, value: (l) => l.qty },
  { header: "Sản phẩm đối chiếu", width: 36, value: (l) => l.matchedProductName ?? null },
  { header: "Giá bán/đv", width: 16, value: (l) => l.unitPriceVnd ?? null, fmt: VND_FORMAT },
  { header: "Doanh thu", width: 16, value: (l) => l.revenueVnd ?? null, fmt: VND_FORMAT },
  { header: "Giá vốn/đv", width: 16, value: (l) => l.unitCostVnd ?? null, fmt: VND_FORMAT, group: "cost" },
  { header: "Cước/đv", width: 14, value: (l) => l.unitShippingVnd ?? null, fmt: VND_FORMAT, group: "cost" },
  { header: "Đóng gói/đv", width: 14, value: (l) => l.unitPackingVnd ?? null, fmt: VND_FORMAT, group: "cost" },
  { header: "Tổng chi phí", width: 16, value: (l) => l.totalCostVnd ?? null, fmt: VND_FORMAT, group: "cost" },
  { header: "LN gộp", width: 16, value: (l) => l.grossProfitVnd ?? null, fmt: VND_FORMAT, group: "profit" },
  { header: "Biên LN", width: 10, value: (l) => l.margin ?? null, fmt: PCT_FORMAT, group: "profit" },
  { header: "Ghi chú", width: 40, value: (l) => l.note ?? null },
];

const INK = "FF1F2A44";
const PAPER = "FFF6F1E7";

/** Cột chi phí / LN chỉ xuất khi ít nhất một dòng có dữ liệu (người xem có quyền). */
export async function buildBatchReportWorkbook(input: BatchReportInput): Promise<ArrayBuffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "sd-hudixink";
  wb.created = input.generatedAt ?? new Date();
  const ws = wb.addWorksheet(`Báo cáo ${input.batch.label}`.slice(0, 31));

  const hasGroup = (g: "cost" | "profit") =>
    input.lines.some((l) =>
      COLS.filter((c) => c.group === g).some((c) => c.value(l, 0) !== null),
    );
  const cols = COLS.filter((c) => !c.group || hasGroup(c.group));
  const lastCol = cols.length;

  ws.mergeCells(1, 1, 1, lastCol);
  const title = ws.getCell(1, 1);
  title.value = `BÁO CÁO DOANH THU & LỢI NHUẬN — ${input.batch.label.toUpperCase()}`;
  title.font = { bold: true, size: 14, color: { argb: INK } };

  const meta = [
    input.batch.code ? `Mã đợt: ${input.batch.code}` : null,
    input.batch.carrierName ? `Vận chuyển: ${input.batch.carrierName}` : null,
    input.batch.trackingNo ? `Mã vận đơn: ${input.batch.trackingNo}` : null,
  ].filter(Boolean);
  if (meta.length) {
    ws.mergeCells(2, 1, 2, lastCol);
    ws.getCell(2, 1).value = meta.join("  ·  ");
    ws.getCell(2, 1).font = { italic: true, color: { argb: "FF666666" } };
  }

  // KPI: hàng 4 = nhãn, hàng 5 = giá trị.
  const s = input.summary;
  const kpis: { label: string; value: number | null; fmt: string }[] = [
    { label: "Doanh thu", value: s.revenueVnd, fmt: VND_FORMAT },
  ];
  if (s.costVnd != null) kpis.push({ label: "Chi phí dòng đủ dữ liệu", value: s.costVnd, fmt: VND_FORMAT });
  if (s.profitVnd != null) kpis.push({ label: "LN gộp", value: s.profitVnd, fmt: VND_FORMAT });
  if (s.margin != null) kpis.push({ label: "Biên LN", value: s.margin, fmt: PCT_FORMAT });
  kpis.push({ label: "Dòng cần xác nhận", value: s.needsReviewCount, fmt: "0" });
  kpis.forEach((k, i) => {
    const col = i * 2 + 1;
    const last = col + 1 <= lastCol ? col + 1 : col;
    if (last > col) {
      ws.mergeCells(4, col, 4, last);
      ws.mergeCells(5, col, 5, last);
    }
    const lc = ws.getCell(4, col);
    lc.value = k.label;
    lc.font = { bold: true, color: { argb: "FF666666" }, size: 10 };
    const vc = ws.getCell(5, col);
    vc.value = k.value;
    vc.numFmt = k.fmt;
    vc.font = { bold: true, size: 13, color: { argb: INK } };
    vc.alignment = { horizontal: "left" };
  });

  const HEADER_ROW = 7;
  const header = ws.getRow(HEADER_ROW);
  cols.forEach((c, i) => {
    const cell = header.getCell(i + 1);
    cell.value = c.header;
    ws.getColumn(i + 1).width = c.width;
  });
  header.font = { bold: true, color: { argb: "FFFFFFFF" } };
  header.fill = { type: "pattern", pattern: "solid", fgColor: { argb: INK } };
  header.alignment = { vertical: "middle", wrapText: true };
  header.height = 28;

  input.lines.forEach((line, idx) => {
    const row = ws.getRow(HEADER_ROW + 1 + idx);
    cols.forEach((c, i) => {
      const v = c.value(line, idx);
      const cell = row.getCell(i + 1);
      cell.value = v;
      if (c.fmt && v !== null) cell.numFmt = c.fmt;
      cell.border = { bottom: { style: "hair", color: { argb: "FFCCCCCC" } } };
      if (c.header === "Ghi chú" || c.header.startsWith("Sản phẩm")) cell.alignment = { wrapText: true, vertical: "top" };
    });
    if (line.note?.toUpperCase().includes("XÁC NHẬN")) {
      row.fill = { type: "pattern", pattern: "solid", fgColor: { argb: PAPER } };
    }
  });

  ws.views = [{ state: "frozen", ySplit: HEADER_ROW }];
  return workbookToArrayBuffer(wb);
}
