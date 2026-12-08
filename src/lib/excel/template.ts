import ExcelJS from "exceljs";
import { workbookToArrayBuffer } from "./util";

export const SHEET_PRODUCTS = "San_pham";
export const SHEET_ORDERS = "Don_hang";
/** Dòng ví dụ trong mẫu bắt đầu bằng tiền tố này; bộ đọc bỏ qua. */
export const EXAMPLE_PREFIX = "Ví dụ";

export const PRODUCT_HEADERS = [
  "Tên tiếng Việt",
  "Tên gốc",
  "Thương hiệu",
  "Mã danh mục",
  "Đơn vị",
  "Biến thể",
  "Cân nặng (g)",
  "Mã JAN",
  "Giá vốn tham khảo (JPY)",
  "Bí danh (cách nhau bằng ;)",
] as const;

export const ORDER_HEADERS = [
  "Mã / tên khách",
  "Ngày đặt",
  "Kênh",
  "Lời khách đặt",
  "Số lượng",
  "SKU hoặc tên sản phẩm đối chiếu",
  "Ghi chú",
] as const;

function styleHeader(ws: ExcelJS.Worksheet, widths: number[]) {
  const row = ws.getRow(1);
  row.font = { bold: true, color: { argb: "FFFFFFFF" } };
  row.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF264A7F" } };
  row.alignment = { vertical: "middle", wrapText: true };
  row.height = 32;
  widths.forEach((w, i) => (ws.getColumn(i + 1).width = w));
  ws.views = [{ state: "frozen", ySplit: 1 }];
}

export async function buildImportTemplate(): Promise<ArrayBuffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "sd-hudixink";

  const p = wb.addWorksheet(SHEET_PRODUCTS);
  p.addRow([...PRODUCT_HEADERS]);
  p.addRow([
    `${EXAMPLE_PREFIX}: Kem mắt Elixir`,
    "エリクシール シュペリエル",
    "Shiseido",
    "cosmetics",
    "hộp",
    "15g",
    35,
    "4901872000000",
    1980,
    "kem mắt elixir; elixir mắt",
  ]);
  styleHeader(p, [32, 28, 18, 16, 10, 16, 14, 18, 20, 36]);

  const o = wb.addWorksheet(SHEET_ORDERS);
  o.addRow([...ORDER_HEADERS]);
  o.addRow([
    `${EXAMPLE_PREFIX}: Chị Xuân`,
    "2026-12-08",
    "zalo",
    "1 kem mắt elixir",
    1,
    "Kem mắt Elixir",
    "",
  ]);
  styleHeader(o, [24, 14, 12, 36, 10, 36, 30]);
  o.getColumn(2).numFmt = "yyyy-mm-dd";

  return workbookToArrayBuffer(wb);
}
