/**
 * Logic thuần cho bước nhập Excel: chuẩn hoá khoá, phân loại sản phẩm mới / trùng,
 * gom đơn theo khách, dựng payload RPC. Không đụng DB nên test được bằng Vitest.
 */
import { MESSAGES, type Messages } from "@/i18n/messages";
import { createTranslator, type Translator } from "@/i18n/translate";
import type { ImportCustomerRow, ImportOrderRow, ImportProductRow, ImportVendorRow } from "@/lib/excel/parse-import";
import type { LegacyReportLine } from "@/lib/excel/parse-legacy-report";

const defaultT = createTranslator(MESSAGES.vi);

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
/** Ngưỡng điểm search_variants để tự khớp sản phẩm; thấp hơn thì coi là chưa khớp. */
export const MATCH_SCORE_THRESHOLD = 0.8;

/** Bỏ dấu, hạ chữ thường, gộp khoảng trắng: dùng làm khoá so khớp tên. */
export function normKey(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/đ/g, "d")
    .replace(/\s+/g, " ")
    .trim();
}

export function chunk<T>(arr: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

export function validateUpload(
  file: { name: string; size: number } | null | undefined,
  t: Translator<Messages> = defaultT,
):
  | { ok: true }
  | { ok: false; error: string } {
  if (!file || file.size === 0) return { ok: false, error: t("settings.import.upload.required") };
  if (!file.name.toLowerCase().endsWith(".xlsx")) return { ok: false, error: t("settings.import.upload.onlyXlsx") };
  if (file.size > MAX_UPLOAD_BYTES) return { ok: false, error: t("settings.import.upload.tooLarge") };
  return { ok: true };
}

/* ----------------------------- Danh mục hiện có ---------------------------- */

export type ExistingCustomer = { id: string; code: string; name: string };
export type ExistingVariant = {
  variantId: string;
  productId: string;
  productName: string;
  label: string;
  sku: string;
  variantSku: string;
  janCode: string | null;
};

export function findCustomer(customers: readonly ExistingCustomer[], text: string): ExistingCustomer | null {
  const t = text.trim();
  if (!t) return null;
  const lower = t.toLowerCase();
  const byCode = customers.find((c) => c.code.toLowerCase() === lower);
  if (byCode) return byCode;
  const key = normKey(t);
  return customers.find((c) => normKey(c.name) === key) ?? null;
}

/** Khớp chính xác theo SKU / SKU biến thể / JAN / tên sản phẩm (không dấu). */
export function findVariantExact(variants: readonly ExistingVariant[], text: string): ExistingVariant | null {
  const t = text.trim();
  if (!t) return null;
  const lower = t.toLowerCase();
  const bySku = variants.find(
    (v) => v.sku.toLowerCase() === lower || v.variantSku.toLowerCase() === lower || (v.janCode ?? "") === t,
  );
  if (bySku) return bySku;
  const key = normKey(t);
  const named = variants.filter((v) => normKey(v.productName) === key);
  if (named.length === 1) return named[0];
  // Nhiều biến thể cùng tên: chỉ khớp khi chuỗi đã gồm nhãn biến thể.
  return variants.find((v) => normKey(`${v.productName} ${v.label}`) === key) ?? null;
}

/* ------------------------- Khách hàng / nhà cung cấp ----------------------- */

export type MasterStatus = "new" | "update" | "duplicate" | "duplicate_in_file" | "ambiguous";
export type PlannedCustomer = { row: ImportCustomerRow; status: MasterStatus; existing: ExistingCustomer | null };

/**
 * Khách trong sheet Khach_hang. Có mã → chỉ khớp theo mã (không có thì là khách mới).
 * Không mã → khớp theo tên (không dấu); trùng tên nhiều khách thì "ambiguous", không cập nhật ai.
 * Đã có → cập nhật thông tin.
 */
export function classifyCustomers(
  rows: readonly ImportCustomerRow[],
  customers: readonly ExistingCustomer[],
): PlannedCustomer[] {
  const seen = new Set<string>();
  return rows.map((row) => {
    let existing: ExistingCustomer | null = null;
    const code = row.code?.trim().toLowerCase();
    if (code) {
      existing = customers.find((c) => c.code.toLowerCase() === code) ?? null;
    } else {
      const key = normKey(row.name);
      const named = customers.filter((c) => normKey(c.name) === key);
      if (named.length > 1) return { row, status: "ambiguous", existing: null };
      existing = named[0] ?? null;
    }
    const key = existing ? `id:${existing.id}` : code ? `code:${code}` : `name:${normKey(row.name)}`;
    if (seen.has(key)) return { row, status: "duplicate_in_file", existing };
    seen.add(key);
    return { row, status: existing ? "update" : "new", existing };
  });
}

export type ExistingVendor = { id: string; code: string; name: string };
export type PlannedVendor = { row: ImportVendorRow; status: MasterStatus };

/** Nhà cung cấp: chỉ thêm mới; trùng mã hoặc tên (không dấu) với cái đã có thì bỏ qua. */
export function classifyVendors(rows: readonly ImportVendorRow[], vendors: readonly ExistingVendor[]): PlannedVendor[] {
  const codes = new Set(vendors.map((v) => v.code.toLowerCase()));
  const names = new Set(vendors.map((v) => normKey(v.name)));
  const seen = new Set<string>();
  return rows.map((row) => {
    const key = normKey(row.name);
    if (seen.has(key) || (row.code && seen.has(`code:${row.code.toLowerCase()}`))) return { row, status: "duplicate_in_file" };
    seen.add(key);
    if (row.code) seen.add(`code:${row.code.toLowerCase()}`);
    if (names.has(key) || (row.code && codes.has(row.code.toLowerCase()))) return { row, status: "duplicate" };
    return { row, status: "new" };
  });
}

export type OwnerProfile = { id: string; fullName: string; email: string | null };

/** Người phụ trách theo tên hiển thị hoặc email (không dấu); trùng tên nhiều người thì coi như không khớp. */
export function findOwner(owners: readonly OwnerProfile[], text: string | null): OwnerProfile | null {
  const t = text?.trim();
  if (!t) return null;
  const lower = t.toLowerCase();
  const byEmail = owners.find((o) => o.email?.toLowerCase() === lower);
  if (byEmail) return byEmail;
  const key = normKey(t);
  const named = owners.filter((o) => normKey(o.fullName) === key);
  return named.length === 1 ? named[0] : null;
}

/* ------------------------------- Sản phẩm --------------------------------- */

export type ProductStatus = "new_product" | "new_variant" | "duplicate" | "duplicate_in_file";
export type PlannedProduct = {
  row: ImportProductRow;
  status: ProductStatus;
  reason: string | null;
};

export function classifyProducts(
  rows: readonly ImportProductRow[],
  variants: readonly ExistingVariant[],
  t: Translator<Messages> = defaultT,
): PlannedProduct[] {
  const productByName = new Map<string, string>();
  const variantKeys = new Set<string>();
  const jans = new Set<string>();
  for (const v of variants) {
    const pk = normKey(v.productName);
    if (!productByName.has(pk)) productByName.set(pk, v.productId);
    variantKeys.add(`${v.productId}|${normKey(v.label)}`);
    if (v.janCode) jans.add(v.janCode);
  }
  const namesInFile = new Set<string>();
  const seenInFile = new Set<string>();

  return rows.map((row) => {
    const pk = normKey(row.nameVi);
    const lk = normKey(row.variantLabel);
    const fileKey = `${pk}|${lk}`;
    if (seenInFile.has(fileKey)) {
      return { row, status: "duplicate_in_file", reason: t("settings.import.reason.duplicateInFile") };
    }
    if (row.janCode && jans.has(row.janCode)) {
      seenInFile.add(fileKey);
      return { row, status: "duplicate", reason: t("settings.import.reason.janExists") };
    }
    seenInFile.add(fileKey);
    const pid = productByName.get(pk);
    if (pid) {
      if (variantKeys.has(`${pid}|${lk}`)) {
        return { row, status: "duplicate", reason: t("settings.import.reason.alreadyExists") };
      }
      if (row.janCode) jans.add(row.janCode);
      return { row, status: "new_variant", reason: t("settings.import.reason.addVariant") };
    }
    if (row.janCode) jans.add(row.janCode);
    if (namesInFile.has(pk)) return { row, status: "new_variant", reason: t("settings.import.reason.addVariantAbove") };
    namesInFile.add(pk);
    return { row, status: "new_product", reason: null };
  });
}

/* --------------------------------- Đơn hàng -------------------------------- */

export type OrderLine = {
  row: number;
  requestedText: string;
  qty: number;
  matchText: string | null;
  note: string | null;
  needsReview: boolean;
};

export type OrderGroup = {
  customerText: string;
  /** Người phụ trách như trong file (Don_hang); null = người nhập. */
  ownerText?: string | null;
  orderDate: string | null;
  channel: string;
  lines: OrderLine[];
};

/** Template: mỗi (khách, ngày, kênh, người phụ trách) một đơn. */
export function groupTemplateOrders(rows: readonly ImportOrderRow[]): OrderGroup[] {
  const groups = new Map<string, OrderGroup>();
  for (const r of rows) {
    const key = `${normKey(r.customer)}|${r.orderDate ?? ""}|${r.channel}|${normKey(r.owner ?? "")}`;
    let g = groups.get(key);
    if (!g) {
      g = { customerText: r.customer, ownerText: r.owner, orderDate: r.orderDate, channel: r.channel, lines: [] };
      groups.set(key, g);
    }
    g.lines.push({
      row: r.row,
      requestedText: r.requestedText,
      qty: r.qty,
      matchText: r.matchText,
      note: r.note,
      needsReview: false,
    });
  }
  return [...groups.values()];
}

export type LegacyPlan = {
  /** Tên khách chưa có trong hệ thống (mỗi tên một lần). */
  customersToCreate: string[];
  /** Tên sản phẩm đối chiếu cần khớp / tạo (mỗi tên một lần, giữ cách viết lần đầu). */
  productNames: string[];
  /** Mỗi khách một đơn. */
  groups: OrderGroup[];
};

export function planLegacy(lines: readonly LegacyReportLine[], customers: readonly ExistingCustomer[]): LegacyPlan {
  const groups = new Map<string, OrderGroup>();
  const names = new Map<string, string>();
  const missing = new Map<string, string>();
  lines.forEach((l, i) => {
    const ck = normKey(l.customerName);
    let g = groups.get(ck);
    if (!g) {
      g = { customerText: l.customerName, orderDate: null, channel: "zalo", lines: [] };
      groups.set(ck, g);
      if (!findCustomer(customers, l.customerName)) missing.set(ck, l.customerName);
    }
    g.lines.push({
      row: i + 1,
      requestedText: l.requestedText,
      qty: l.qty,
      matchText: l.matchedProductName,
      note: l.note,
      needsReview: l.needsReview,
    });
    if (l.matchedProductName) {
      const pk = normKey(l.matchedProductName);
      if (!names.has(pk)) names.set(pk, l.matchedProductName);
    }
  });
  return { customersToCreate: [...missing.values()], productNames: [...names.values()], groups: [...groups.values()] };
}

export type RpcOrderItem = { requested_text: string; qty: number; variant_id?: string; note?: string };

/**
 * Dựng `p_items` cho create_sales_order. `variantFor` trả variant_id theo matchText (hoặc null).
 * Dòng needsReview được trả riêng (lineNo bắt đầu từ 1) để đánh dấu needs_review sau khi tạo đơn,
 * vì RPC chỉ tự đánh dấu dòng chưa khớp sản phẩm.
 */
export function buildRpcItems(
  lines: readonly OrderLine[],
  variantFor: (matchText: string | null) => string | null,
): { items: RpcOrderItem[]; reviews: { lineNo: number; reason: string }[] } {
  const items: RpcOrderItem[] = [];
  const reviews: { lineNo: number; reason: string }[] = [];
  lines.forEach((l, i) => {
    const variantId = variantFor(l.matchText);
    const item: RpcOrderItem = { requested_text: l.requestedText, qty: l.qty };
    if (variantId) item.variant_id = variantId;
    if (l.note) item.note = l.note;
    items.push(item);
    if (l.needsReview) reviews.push({ lineNo: i + 1, reason: l.note ?? "Cần xác nhận" });
  });
  return { items, reviews };
}
