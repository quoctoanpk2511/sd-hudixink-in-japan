import ExcelJS from "exceljs";
import { workbookToArrayBuffer } from "./util";

export const SHEET_PRODUCTS = "San_pham";
export const SHEET_ORDERS = "Don_hang";
export const SHEET_CUSTOMERS = "Khach_hang";
export const SHEET_VENDORS = "Nha_cung_cap";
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
  "Giá vốn tham khảo",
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
  "Người phụ trách",
] as const;

export const CUSTOMER_HEADERS = [
  "Mã khách",
  "Tên khách",
  "Số điện thoại",
  "Zalo",
  "Facebook",
  "Nhóm khách (lẻ / sỉ / người nhà)",
  "% lãi riêng",
  "Người nhận",
  "SĐT người nhận",
  "Địa chỉ giao hàng",
  "Ghi chú",
] as const;

export const VENDOR_HEADERS = [
  "Mã nhà cung cấp",
  "Tên nhà cung cấp",
  "Loại (cửa hàng / online)",
  "Website",
  "Địa chỉ",
  "Miễn thuế (có / không)",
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

/** Ký hiệu tiền của cột "Giá vốn tham khảo" theo tiền tệ giá mua đang dùng. */
function costHeader(currency: "VND" | "JPY") {
  return `Giá vốn tham khảo (${currency === "JPY" ? "JPY" : "VND"})`;
}

export async function buildImportTemplate(opts: { costCurrency?: "VND" | "JPY" } = {}): Promise<ArrayBuffer> {
  const currency = opts.costCurrency ?? "VND";
  const wb = new ExcelJS.Workbook();
  wb.creator = "sd-hudixink";

  const c = wb.addWorksheet(SHEET_CUSTOMERS);
  c.addRow([...CUSTOMER_HEADERS]);
  c.addRow([
    "",
    `${EXAMPLE_PREFIX}: Chị Xuân`,
    "0912345678",
    "0912345678",
    "",
    "lẻ",
    null,
    "Nguyễn Thị Xuân",
    "0912345678",
    "12 Láng Hạ, Đống Đa, Hà Nội",
    "",
  ]);
  styleHeader(c, [12, 24, 16, 16, 24, 18, 12, 22, 16, 40, 30]);

  const v = wb.addWorksheet(SHEET_VENDORS);
  v.addRow([...VENDOR_HEADERS]);
  v.addRow(["", `${EXAMPLE_PREFIX}: Amazon Japan`, "online", "https://www.amazon.co.jp", "", "không", ""]);
  styleHeader(v, [16, 28, 18, 32, 32, 16, 30]);

  const p = wb.addWorksheet(SHEET_PRODUCTS);
  p.addRow(PRODUCT_HEADERS.map((h) => (h === "Giá vốn tham khảo" ? costHeader(currency) : h)));
  p.addRow([
    `${EXAMPLE_PREFIX}: Kem mắt Elixir`,
    "エリクシール シュペリエル",
    "Shiseido",
    "cosmetics",
    "hộp",
    "15g",
    35,
    "4901872000000",
    currency === "JPY" ? 1980 : 340000,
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
    "",
  ]);
  styleHeader(o, [24, 14, 12, 36, 10, 36, 30, 20]);
  o.getColumn(2).numFmt = "yyyy-mm-dd";

  return workbookToArrayBuffer(wb);
}
