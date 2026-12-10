import type ExcelJS from "exceljs";
import { MESSAGES, type Messages } from "@/i18n/messages";
import { createTranslator, type Translator } from "@/i18n/translate";
import { cellNumber, cellText, loadWorkbook } from "./util";

export type LegacyReportLine = {
  customerName: string;
  requestedText: string;
  qty: number;
  matchedProductName: string | null;
  note: string | null;
  /** Ghi chú chứa "XÁC NHẬN". */
  needsReview: boolean;
};

export type LegacyReportResult = {
  /** Ví dụ "Đợt 1"; lấy từ tiêu đề hoặc tên sheet. */
  batchLabel: string;
  lines: LegacyReportLine[];
  errors: string[];
};

const defaultT = createTranslator(MESSAGES.vi);
const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();

/**
 * Đọc sheet "Báo Cáo Đợt N". Chỉ lấy khách, lời khách đặt, SL, sản phẩm đối chiếu, ghi chú
 * (không lấy giá vốn / giá bán, xem hợp đồng phase1 mục 0.3).
 */
export async function parseLegacyBatchReport(
  buf: ArrayBuffer,
  t: Translator<Messages> = defaultT,
): Promise<LegacyReportResult> {
  const empty: LegacyReportResult = { batchLabel: "", lines: [], errors: [] };
  let wb: ExcelJS.Workbook;
  try {
    wb = await loadWorkbook(buf);
  } catch {
    return { ...empty, errors: [t("settings.import.parse.legacyUnreadable")] };
  }
  const ws =
    wb.worksheets.find((w) => norm(w.name).startsWith("báo cáo")) ?? wb.worksheets[0];
  if (!ws) return { ...empty, errors: [t("settings.import.parse.legacyNoSheet")] };

  // Tìm hàng tiêu đề: chứa "STT" và "Khách hàng".
  let headerRow = 0;
  const cols: { customer: number; requested: number; qty: number; matched: number; note: number } = {
    customer: 0,
    requested: 0,
    qty: 0,
    matched: 0,
    note: 0,
  };
  const limit = Math.min(ws.rowCount, 40);
  for (let r = 1; r <= limit && !headerRow; r++) {
    const row = ws.getRow(r);
    const texts = new Map<number, string>();
    row.eachCell({ includeEmpty: false }, (cell, col) => texts.set(col, norm(cellText(cell))));
    const vals = [...texts.values()];
    if (vals.includes("stt") && vals.includes("khách hàng")) {
      headerRow = r;
      for (const [col, text] of texts) {
        if (text === "khách hàng") cols.customer = col;
        else if (text === "sản phẩm khách đặt") cols.requested = col;
        else if (text === "sl") cols.qty = col;
        else if (text.startsWith("sản phẩm đối chiếu")) cols.matched = col;
        else if (text.includes("ghi chú")) cols.note = col;
      }
    }
  }
  if (!headerRow || !cols.customer || !cols.requested || !cols.qty) {
    return { ...empty, errors: [t("settings.import.parse.legacyNoHeader")] };
  }

  let batchLabel = "";
  for (let r = 1; r < headerRow && !batchLabel; r++) {
    const m = /ĐỢT\s*(\d+)/i.exec(cellText(ws.getRow(r).getCell(1)));
    if (m) batchLabel = `Đợt ${m[1]}`;
  }
  if (!batchLabel) {
    const m = /đợt\s*(\d+)/i.exec(ws.name);
    batchLabel = m ? `Đợt ${m[1]}` : ws.name;
  }

  const lines: LegacyReportLine[] = [];
  for (let r = headerRow + 1; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const customerName = cellText(row.getCell(cols.customer));
    const requestedText = cellText(row.getCell(cols.requested));
    const first = cellText(row.getCell(1));
    if (/^tổng/i.test(first) || /^tổng/i.test(customerName) || /^tổng/i.test(requestedText)) continue;
    const qty = cellNumber(row.getCell(cols.qty));
    if (!customerName || !requestedText || qty == null || qty <= 0) continue;
    const matched = cols.matched ? cellText(row.getCell(cols.matched)) : "";
    const note = cols.note ? cellText(row.getCell(cols.note)) : "";
    lines.push({
      customerName,
      requestedText,
      qty,
      matchedProductName: matched || null,
      note: note || null,
      needsReview: note.toUpperCase().includes("XÁC NHẬN"),
    });
  }
  return { batchLabel, lines, errors: [] };
}
