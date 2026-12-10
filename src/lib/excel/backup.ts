import ExcelJS from "exceljs";
import { VND_FORMAT } from "./export-batch-report";
import { workbookToArrayBuffer } from "./util";

export type BackupRow = Record<string, unknown>;
/** Một trang dữ liệu + tổng số dòng của bảng. */
export type FetchPage = (from: number, to: number) => Promise<{ rows: BackupRow[]; total: number }>;

const PAGE = 1000;

/**
 * Đọc hết một bảng. API có thể trả ít dòng hơn yêu cầu (giới hạn max_rows), nên dừng theo tổng số dòng;
 * thiếu dòng thì ném lỗi: bản sao lưu thiếu mà không báo còn tệ hơn không có.
 */
export async function fetchAll(name: string, fetchPage: FetchPage): Promise<BackupRow[]> {
  const out: BackupRow[] = [];
  for (;;) {
    const { rows, total } = await fetchPage(out.length, out.length + PAGE - 1);
    out.push(...rows);
    if (out.length >= total) return out;
    if (rows.length === 0) throw new Error(`Backup ${name}: ${out.length}/${total}`);
  }
}

/** Bảng → workbook: một sheet thông tin + mỗi bảng một sheet, giữ nguyên tên cột của DB. */
export async function buildBackupWorkbook(
  tables: { name: string; rows: BackupRow[] }[],
  info: { title: string; createdLabel: string; createdAt: string; tableLabel: string; rowsLabel: string },
): Promise<ArrayBuffer> {
  const wb = new ExcelJS.Workbook();
  const head = wb.addWorksheet("INFO");
  head.columns = [{ width: 34 }, { width: 22 }];
  head.addRow([info.title]).font = { bold: true, size: 14 };
  head.addRow([info.createdLabel, info.createdAt]);
  head.addRow([]);
  head.addRow([info.tableLabel, info.rowsLabel]).font = { bold: true };
  for (const t of tables) head.addRow([t.name, t.rows.length]);

  for (const { name, rows } of tables) {
    const ws = wb.addWorksheet(name.slice(0, 31), { views: [{ state: "frozen", ySplit: 1 }] });
    const cols = Object.keys(rows[0] ?? {});
    if (cols.length === 0) continue;
    ws.columns = cols.map((key) => ({
      header: key,
      key,
      width: Math.min(40, Math.max(12, key.length + 2)),
      ...(key.endsWith("_vnd") && key !== "fx_rate_jpy_vnd" ? { style: { numFmt: VND_FORMAT } } : {}),
    }));
    ws.getRow(1).font = { bold: true };
    for (const row of rows) ws.addRow(cols.map((c) => cell(row[c])));
  }
  return workbookToArrayBuffer(wb);
}

/** Chuỗi luôn ghi dạng chữ (không thành công thức); mảng / object ghi JSON. */
function cell(v: unknown): string | number | boolean | null {
  if (v === null || v === undefined) return null;
  if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") return v;
  return JSON.stringify(v);
}
