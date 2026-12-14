import { z } from "zod";
import { MESSAGES, type Messages } from "@/i18n/messages";
import { createTranslator, type Translator } from "@/i18n/translate";
import { EXAMPLE_PREFIX, SHEET_CUSTOMERS, SHEET_ORDERS, SHEET_PRODUCTS, SHEET_VENDORS } from "./template";
import { cellDate, cellNumber, cellText, loadWorkbook } from "./util";
import type { CostCurrency } from "@/lib/cost-currency";

const CATEGORIES = ["cosmetics", "supplements", "otc", "food", "other"] as const;
type Channel = "zalo" | "facebook" | "direct" | "other";
const CHANNEL_ALIAS: Record<string, Channel> = {
  zalo: "zalo",
  facebook: "facebook",
  fb: "facebook",
  messenger: "facebook",
  direct: "direct",
  "trực tiếp": "direct",
  "truc tiep": "direct",
  other: "other",
  khác: "other",
};

type CustomerGroup = "retail" | "wholesale" | "family";
const GROUP_ALIAS: Record<string, CustomerGroup> = {
  retail: "retail",
  le: "retail",
  "khach le": "retail",
  wholesale: "wholesale",
  si: "wholesale",
  "khach si": "wholesale",
  family: "family",
  "nguoi nha": "family",
};
const VENDOR_TYPE_ALIAS: Record<string, "store" | "online"> = {
  store: "store",
  "cua hang": "store",
  shop: "store",
  online: "online",
  web: "online",
  website: "online",
};
const YES = new Set(["co", "x", "yes", "true", "1"]);
const NO = new Set(["khong", "no", "false", "0"]);

/** Bỏ dấu, chữ thường, gộp khoảng trắng: so khớp giá trị gõ tay ("Lẻ", "người nhà"…). */
function plain(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export type ImportCustomerRow = {
  row: number;
  code: string | null;
  name: string;
  phone: string | null;
  zalo: string | null;
  facebook: string | null;
  /** null = để trống (khách mới dùng "retail", khách cũ giữ nguyên). */
  groupCode: CustomerGroup | null;
  markupPct: number | null;
  recipient: string | null;
  recipientPhone: string | null;
  address: string | null;
  note: string | null;
};

export type ImportVendorRow = {
  row: number;
  code: string | null;
  name: string;
  type: "store" | "online";
  url: string | null;
  address: string | null;
  taxFree: boolean;
  note: string | null;
};

export type ImportProductRow = {
  row: number;
  nameVi: string;
  nameOrigin: string | null;
  brand: string | null;
  categoryCode: (typeof CATEGORIES)[number];
  uom: string;
  variantLabel: string;
  weightG: number | null;
  janCode: string | null;
  refCostJpy: number | null;
  aliases: string[];
};

export type ImportOrderRow = {
  row: number;
  /** Mã hoặc tên khách như trong file; người dùng đối chiếu ở bước xem trước. */
  customer: string;
  /** yyyy-MM-dd hoặc null (dùng ngày nhập). */
  orderDate: string | null;
  channel: Channel;
  requestedText: string;
  qty: number;
  /** SKU hoặc tên sản phẩm để đối chiếu; null nếu để trống. */
  matchText: string | null;
  note: string | null;
  /** Tên người phụ trách như trong file; null = người nhập. */
  owner: string | null;
};

export type ImportParseError = { sheet: string; row: number; message: string };
export type ImportParseResult = {
  customers: ImportCustomerRow[];
  vendors: ImportVendorRow[];
  products: ImportProductRow[];
  orders: ImportOrderRow[];
  errors: ImportParseError[];
};

const intSchema = z.number().int();
const defaultT = createTranslator(MESSAGES.vi);

/** Câu lỗi theo ngôn ngữ của `t` (mặc định tiếng Việt); tên cột / sheet của file mẫu giữ tiếng Việt. */
export async function parseImportWorkbook(
  buf: ArrayBuffer,
  t: Translator<Messages> = defaultT,
  /** Tiền tệ giá mua hiện hành: cột giá vốn tham khảo phải ghi đúng tiền tệ này ("… (VND)"). */
  opts: { costCurrency?: CostCurrency } = {},
): Promise<ImportParseResult> {
  const result: ImportParseResult = { customers: [], vendors: [], products: [], orders: [], errors: [] };
  let wb;
  try {
    wb = await loadWorkbook(buf);
  } catch {
    result.errors.push({ sheet: "", row: 0, message: t("settings.import.parse.unreadable") });
    return result;
  }

  const cs = wb.getWorksheet(SHEET_CUSTOMERS);
  const vs = wb.getWorksheet(SHEET_VENDORS);
  const ps = wb.getWorksheet(SHEET_PRODUCTS);
  const os = wb.getWorksheet(SHEET_ORDERS);
  if (!ps && !os && !cs && !vs) {
    result.errors.push({
      sheet: "",
      row: 0,
      message: t("settings.import.parse.noSheet", { a: SHEET_PRODUCTS, b: SHEET_ORDERS }),
    });
    return result;
  }

  const err = (sheet: string, row: number, message: string) => result.errors.push({ sheet, row, message });

  cs?.eachRow({ includeEmpty: false }, (row, n) => {
    if (n === 1) return;
    const c = (i: number) => row.getCell(i);
    const text = (i: number) => cellText(c(i)) || null;
    const name = cellText(c(2));
    if (![1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].some((i) => cellText(c(i)) !== "")) return;
    if (name.startsWith(EXAMPLE_PREFIX)) return;
    if (!name) return err(SHEET_CUSTOMERS, n, t("settings.import.parse.missingCustomerName"));
    let groupCode: CustomerGroup | null = null;
    const groupRaw = cellText(c(6));
    if (groupRaw) {
      groupCode = GROUP_ALIAS[plain(groupRaw)] ?? null;
      if (!groupCode) return err(SHEET_CUSTOMERS, n, t("settings.import.parse.badGroup", { group: groupRaw }));
    }
    let markupPct: number | null = null;
    if (cellText(c(7)) !== "") {
      const v = cellNumber(c(7));
      if (v == null || v < 0 || v > 500) return err(SHEET_CUSTOMERS, n, t("settings.import.parse.badMarkup"));
      markupPct = v;
    }
    const address = text(10);
    const recipient = text(8);
    const recipientPhone = text(9);
    if (!address && (recipient || recipientPhone)) {
      return err(SHEET_CUSTOMERS, n, t("settings.import.parse.missingAddress"));
    }
    result.customers.push({
      row: n,
      code: text(1),
      name,
      phone: text(3),
      zalo: text(4),
      facebook: text(5),
      groupCode,
      markupPct,
      recipient,
      recipientPhone,
      address,
      note: text(11),
    });
  });

  vs?.eachRow({ includeEmpty: false }, (row, n) => {
    if (n === 1) return;
    const c = (i: number) => row.getCell(i);
    const text = (i: number) => cellText(c(i)) || null;
    const name = cellText(c(2));
    if (![1, 2, 3, 4, 5, 6, 7].some((i) => cellText(c(i)) !== "")) return;
    if (name.startsWith(EXAMPLE_PREFIX)) return;
    if (!name) return err(SHEET_VENDORS, n, t("settings.import.parse.missingVendorName"));
    const typeRaw = cellText(c(3));
    const type = typeRaw ? VENDOR_TYPE_ALIAS[plain(typeRaw)] : "store";
    if (!type) return err(SHEET_VENDORS, n, t("settings.import.parse.badVendorType", { type: typeRaw }));
    const taxRaw = plain(cellText(c(6)));
    if (taxRaw && !YES.has(taxRaw) && !NO.has(taxRaw)) {
      return err(SHEET_VENDORS, n, t("settings.import.parse.badTaxFree"));
    }
    result.vendors.push({
      row: n,
      code: text(1),
      name,
      type,
      url: text(4),
      address: text(5),
      taxFree: YES.has(taxRaw),
      note: text(7),
    });
  });

  // File mẫu cũ / khác chế độ: tiêu đề cột giá vốn không ghi đúng tiền tệ hiện hành thì bỏ giá vốn,
  // tránh đọc ¥ thành ₫ (lệch ~170 lần).
  const costHeader = ps ? cellText(ps.getRow(1).getCell(9)) : "";
  const headerCurrency = /\((JPY|VND)\)/i.exec(costHeader)?.[1]?.toUpperCase() ?? null;
  const costMismatch = !!opts.costCurrency && headerCurrency !== opts.costCurrency;
  let costMismatchReported = false;

  ps?.eachRow({ includeEmpty: false }, (row, n) => {
    if (n === 1) return;
    const c = (i: number) => row.getCell(i);
    const nameVi = cellText(c(1));
    const rest = [2, 3, 4, 5, 6, 7, 8, 9, 10].some((i) => cellText(c(i)) !== "");
    if (!nameVi && !rest) return;
    if (nameVi.startsWith(EXAMPLE_PREFIX)) return;
    if (!nameVi) return err(SHEET_PRODUCTS, n, t("settings.import.parse.missingName"));

    const cat = cellText(c(4)).toLowerCase() || "other";
    if (!(CATEGORIES as readonly string[]).includes(cat)) {
      return err(SHEET_PRODUCTS, n, t("settings.import.parse.badCategory", { cat, list: CATEGORIES.join(", ") }));
    }
    let weightG: number | null = null;
    if (cellText(c(7)) !== "") {
      const w = cellNumber(c(7));
      if (w == null || !intSchema.safeParse(w).success || w <= 0) {
        return err(SHEET_PRODUCTS, n, t("settings.import.parse.badWeight"));
      }
      weightG = w;
    }
    let refCostJpy: number | null = null;
    if (cellText(c(9)) !== "" && costMismatch) {
      if (!costMismatchReported) {
        costMismatchReported = true;
        err(SHEET_PRODUCTS, 1, t("settings.import.parse.costCurrencyMismatch", {
          found: headerCurrency ?? "?",
          expected: opts.costCurrency ?? "",
        }));
      }
    } else if (cellText(c(9)) !== "") {
      const v = cellNumber(c(9));
      if (v == null || !Number.isInteger(v) || v < 0) {
        return err(SHEET_PRODUCTS, n, t("settings.import.parse.badRefCost"));
      }
      refCostJpy = v;
    }
    result.products.push({
      row: n,
      nameVi,
      nameOrigin: cellText(c(2)) || null,
      brand: cellText(c(3)) || null,
      categoryCode: cat as ImportProductRow["categoryCode"],
      uom: cellText(c(5)) || "cái",
      variantLabel: cellText(c(6)) || "Mặc định",
      weightG,
      janCode: cellText(c(8)) || null,
      refCostJpy,
      aliases: cellText(c(10))
        .split(";")
        .map((s) => s.trim())
        .filter(Boolean),
    });
  });

  os?.eachRow({ includeEmpty: false }, (row, n) => {
    if (n === 1) return;
    const c = (i: number) => row.getCell(i);
    const customer = cellText(c(1));
    const requested = cellText(c(4));
    if (![1, 2, 3, 4, 5, 6, 7, 8].some((i) => cellText(c(i)) !== "")) return;
    if (customer.startsWith(EXAMPLE_PREFIX)) return;
    if (!customer) return err(SHEET_ORDERS, n, t("settings.import.parse.missingCustomer"));
    if (!requested) return err(SHEET_ORDERS, n, t("settings.import.parse.missingRequested"));
    const qty = cellNumber(c(5));
    if (qty == null || !Number.isInteger(qty) || qty < 1) {
      return err(SHEET_ORDERS, n, t("settings.import.parse.badQty"));
    }
    const date = cellDate(c(2));
    if (date === undefined) return err(SHEET_ORDERS, n, t("settings.import.parse.badDate"));
    const chRaw = cellText(c(3)).toLowerCase();
    const channel = chRaw === "" ? "zalo" : CHANNEL_ALIAS[chRaw];
    if (!channel) return err(SHEET_ORDERS, n, t("settings.import.parse.badChannel", { ch: chRaw }));
    result.orders.push({
      row: n,
      customer,
      orderDate: date,
      channel,
      requestedText: requested,
      qty,
      matchText: cellText(c(6)) || null,
      note: cellText(c(7)) || null,
      owner: cellText(c(8)) || null,
    });
  });

  return result;
}
