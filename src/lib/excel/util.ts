import ExcelJS from "exceljs";

/** Workbook -> ArrayBuffer thuần (writeBuffer của Node trả Buffer dùng chung pool). */
export async function workbookToArrayBuffer(wb: ExcelJS.Workbook): Promise<ArrayBuffer> {
  const out = (await wb.xlsx.writeBuffer()) as unknown as Uint8Array;
  const copy = new Uint8Array(out.byteLength);
  copy.set(out);
  return copy.buffer;
}

export async function loadWorkbook(buf: ArrayBuffer): Promise<ExcelJS.Workbook> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf);
  return wb;
}

/** Giá trị ô -> chuỗi đã trim (xử lý richText, công thức, hyperlink, Date). Rỗng -> "". */
export function cellText(cell: ExcelJS.Cell | undefined): string {
  if (!cell) return "";
  return valueText(cell.value).trim();
}

function valueText(v: ExcelJS.CellValue): string {
  if (v == null) return "";
  if (typeof v === "string") return v;
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  if (v instanceof Date) return toIsoDate(v);
  if (typeof v === "object") {
    if ("richText" in v && Array.isArray(v.richText)) return v.richText.map((r) => r.text).join("");
    if ("result" in v && v.result !== undefined) return valueText(v.result as ExcelJS.CellValue);
    if ("text" in v && typeof v.text === "string") return v.text;
    if ("error" in v) return "";
  }
  return "";
}

/** Giá trị ô -> số, hoặc null nếu không phải số. */
export function cellNumber(cell: ExcelJS.Cell | undefined): number | null {
  if (!cell) return null;
  let v: unknown = cell.value;
  if (v && typeof v === "object" && !(v instanceof Date) && "result" in v) v = (v as { result: unknown }).result;
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "string") {
    const t = v.trim().replace(/\s/g, "");
    if (t === "") return null;
    const n = Number(t);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

/** Date (Excel lưu UTC nửa đêm) -> yyyy-MM-dd. */
export function toIsoDate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}`;
}

/** Ô ngày: Date | "yyyy-MM-dd" | "dd/MM/yyyy" -> yyyy-MM-dd; rỗng -> null; sai -> undefined. */
export function cellDate(cell: ExcelJS.Cell | undefined): string | null | undefined {
  if (!cell) return null;
  const v = cell.value;
  if (v == null || v === "") return null;
  if (v instanceof Date) return toIsoDate(v);
  const t = cellText(cell);
  if (t === "") return null;
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t);
  if (m) return fmt(+m[1], +m[2], +m[3]);
  m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t);
  if (m) return fmt(+m[3], +m[2], +m[1]);
  return undefined;
}

function fmt(y: number, mo: number, d: number): string | undefined {
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return undefined;
  return toIsoDate(dt);
}
