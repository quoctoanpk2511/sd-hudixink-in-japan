import { z } from "zod";
import { MESSAGES, type Messages } from "@/i18n/messages";
import { createTranslator, type Translator } from "@/i18n/translate";
import { EXAMPLE_PREFIX, SHEET_ORDERS, SHEET_PRODUCTS } from "./template";
import { cellDate, cellNumber, cellText, loadWorkbook } from "./util";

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
};

export type ImportParseError = { sheet: string; row: number; message: string };
export type ImportParseResult = {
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
): Promise<ImportParseResult> {
  const result: ImportParseResult = { products: [], orders: [], errors: [] };
  let wb;
  try {
    wb = await loadWorkbook(buf);
  } catch {
    result.errors.push({ sheet: "", row: 0, message: t("settings.import.parse.unreadable") });
    return result;
  }

  const ps = wb.getWorksheet(SHEET_PRODUCTS);
  const os = wb.getWorksheet(SHEET_ORDERS);
  if (!ps && !os) {
    result.errors.push({
      sheet: "",
      row: 0,
      message: t("settings.import.parse.noSheet", { a: SHEET_PRODUCTS, b: SHEET_ORDERS }),
    });
    return result;
  }

  const err = (sheet: string, row: number, message: string) => result.errors.push({ sheet, row, message });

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
    if (cellText(c(9)) !== "") {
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
    if (![1, 2, 3, 4, 5, 6, 7].some((i) => cellText(c(i)) !== "")) return;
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
    });
  });

  return result;
}
