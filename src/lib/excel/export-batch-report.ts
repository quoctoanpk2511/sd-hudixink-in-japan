import ExcelJS from "exceljs";
import { MESSAGES, type Messages } from "@/i18n/messages";
import { createTranslator, type Translator } from "@/i18n/translate";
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
  /** Dòng cần xác nhận: tô nền (không phụ thuộc ngôn ngữ của ghi chú). */
  needsReview?: boolean;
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

type T = Translator<Messages>;

/** Mặc định tiếng Việt: giữ nguyên đầu ra cũ để parseLegacyBatchReport và test đối chiếu đọc lại được. */
const defaultT: T = createTranslator(MESSAGES.vi);

type Col = {
  key: string;
  header: (t: T) => string;
  wrap?: boolean;
  width: number;
  value: (l: BatchReportLine, i: number) => string | number | null;
  fmt?: string;
  group?: "cost" | "profit";
};

const COLS: Col[] = [
  { key: "no", header: (t) => t("batches.excel.colNo"), width: 6, value: (l, i) => l.stt ?? i + 1 },
  { key: "batch", header: (t) => t("batches.excel.colBatch"), width: 10, value: (l) => l.batchLabel ?? null },
  { key: "customer", header: (t) => t("batches.excel.colCustomer"), width: 20, value: (l) => l.customerName },
  { key: "requested", header: (t) => t("batches.excel.colRequested"), width: 34, wrap: true, value: (l) => l.requestedText },
  { key: "qty", header: (t) => t("batches.excel.colQty"), width: 6, value: (l) => l.qty },
  { key: "matched", header: (t) => t("batches.excel.colMatched"), width: 36, wrap: true, value: (l) => l.matchedProductName ?? null },
  { key: "unitPrice", header: (t) => t("batches.excel.colUnitPrice"), width: 16, value: (l) => l.unitPriceVnd ?? null, fmt: VND_FORMAT },
  { key: "revenue", header: (t) => t("batches.excel.colRevenue"), width: 16, value: (l) => l.revenueVnd ?? null, fmt: VND_FORMAT },
  { key: "unitCost", header: (t) => t("batches.excel.colUnitCost"), width: 16, value: (l) => l.unitCostVnd ?? null, fmt: VND_FORMAT, group: "cost" },
  { key: "freight", header: (t) => t("batches.excel.colFreight"), width: 14, value: (l) => l.unitShippingVnd ?? null, fmt: VND_FORMAT, group: "cost" },
  { key: "packing", header: (t) => t("batches.excel.colPacking"), width: 14, value: (l) => l.unitPackingVnd ?? null, fmt: VND_FORMAT, group: "cost" },
  { key: "totalCost", header: (t) => t("batches.excel.colTotalCost"), width: 16, value: (l) => l.totalCostVnd ?? null, fmt: VND_FORMAT, group: "cost" },
  { key: "profit", header: (t) => t("batches.excel.colProfit"), width: 16, value: (l) => l.grossProfitVnd ?? null, fmt: VND_FORMAT, group: "profit" },
  { key: "margin", header: (t) => t("batches.excel.colMargin"), width: 10, value: (l) => l.margin ?? null, fmt: PCT_FORMAT, group: "profit" },
  { key: "note", header: (t) => t("batches.excel.colNote"), width: 40, wrap: true, value: (l) => l.note ?? null },
];

const INK = "FF1F2A44";
const PAPER = "FFF6F1E7";

/**
 * Cột chi phí / LN chỉ xuất khi ít nhất một dòng có dữ liệu (người xem có quyền).
 * `t` quyết định ngôn ngữ của file; mặc định tiếng Việt.
 */
export async function buildBatchReportWorkbook(input: BatchReportInput, t: T = defaultT): Promise<ArrayBuffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "sd-hudixink";
  wb.created = input.generatedAt ?? new Date();
  const ws = wb.addWorksheet(t("batches.excel.sheet", { label: input.batch.label }).slice(0, 31));

  const hasGroup = (g: "cost" | "profit") =>
    input.lines.some((l) =>
      COLS.filter((c) => c.group === g).some((c) => c.value(l, 0) !== null),
    );
  const cols = COLS.filter((c) => !c.group || hasGroup(c.group));
  const lastCol = cols.length;

  ws.mergeCells(1, 1, 1, lastCol);
  const title = ws.getCell(1, 1);
  title.value = t("batches.excel.title", { label: input.batch.label.toUpperCase() });
  title.font = { bold: true, size: 14, color: { argb: INK } };

  const meta = [
    input.batch.code ? t("batches.excel.metaCode", { v: input.batch.code }) : null,
    input.batch.carrierName ? t("batches.excel.metaCarrier", { v: input.batch.carrierName }) : null,
    input.batch.trackingNo ? t("batches.excel.metaTracking", { v: input.batch.trackingNo }) : null,
  ].filter(Boolean);
  if (meta.length) {
    ws.mergeCells(2, 1, 2, lastCol);
    ws.getCell(2, 1).value = meta.join("  ·  ");
    ws.getCell(2, 1).font = { italic: true, color: { argb: "FF666666" } };
  }

  // KPI: hàng 4 = nhãn, hàng 5 = giá trị.
  const s = input.summary;
  const kpis: { label: string; value: number | null; fmt: string }[] = [
    { label: t("batches.excel.kpiRevenue"), value: s.revenueVnd, fmt: VND_FORMAT },
  ];
  if (s.costVnd != null) kpis.push({ label: t("batches.excel.kpiCost"), value: s.costVnd, fmt: VND_FORMAT });
  if (s.profitVnd != null) kpis.push({ label: t("batches.excel.kpiProfit"), value: s.profitVnd, fmt: VND_FORMAT });
  if (s.margin != null) kpis.push({ label: t("batches.excel.kpiMargin"), value: s.margin, fmt: PCT_FORMAT });
  kpis.push({ label: t("batches.excel.kpiReview"), value: s.needsReviewCount, fmt: "0" });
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
    cell.value = c.header(t);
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
      if (c.wrap) cell.alignment = { wrapText: true, vertical: "top" };
    });
    if (line.needsReview || line.note?.toUpperCase().includes("XÁC NHẬN")) {
      row.fill = { type: "pattern", pattern: "solid", fgColor: { argb: PAPER } };
    }
  });

  ws.views = [{ state: "frozen", ySplit: HEADER_ROW }];
  return workbookToArrayBuffer(wb);
}
