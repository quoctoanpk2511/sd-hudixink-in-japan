/** Logic thuần của nhật ký thao tác: so sánh bản ghi cũ / mới. */

export const AUDIT_TABLES = [
  "quotations",
  "sales_orders",
  "order_item_costs",
  "purchases",
  "batches",
  "payments",
  "user_roles",
  "role_permissions",
  "profiles",
  // Dữ liệu gốc: chỉ có bản chụp khi Super Admin xoá hẳn (delete_product / customer / vendor / carrier).
  "products",
  "product_variants",
  "product_aliases",
  "customers",
  "customer_addresses",
  "vendors",
  "carriers",
] as const;
export type AuditTable = (typeof AUDIT_TABLES)[number];
export type AuditAction = "INSERT" | "UPDATE" | "DELETE";

export type AuditRecord = Record<string, unknown>;
export type AuditChange = { field: string; from: unknown; to: unknown };

/** Trường kỹ thuật, không hiện. */
const IGNORED = new Set(["id", "order_item_id", "created_at", "created_by", "updated_at", "granted_at", "granted_by", "locale"]);

/** Khi tạo / xoá chỉ hiện các trường chính, không đổ cả bản ghi. */
const SUMMARY: Record<AuditTable, readonly string[]> = {
  quotations: ["customer_id", "quote_date"],
  sales_orders: ["customer_id", "order_date", "deposit_pct"],
  order_item_costs: ["unit_cost_jpy", "fx_rate_jpy_vnd", "vendor_id"],
  purchases: ["vendor_id", "purchase_date", "fx_rate_jpy_vnd"],
  batches: ["name", "carrier_id"],
  payments: ["customer_id", "kind", "amount_vnd", "method"],
  products: ["name_vi"],
  product_variants: ["label"],
  product_aliases: ["alias"],
  customers: ["code", "name"],
  customer_addresses: ["label", "address"],
  vendors: ["code", "name"],
  carriers: ["code", "name"],
  user_roles: ["user_id", "role_id"],
  role_permissions: ["role_id", "permission_code"],
  profiles: ["full_name"],
};

export function isAuditTable(v: string | undefined): v is AuditTable {
  return (AUDIT_TABLES as readonly string[]).includes(v ?? "");
}

const empty = (v: unknown) => v === null || v === undefined || v === "";

export function auditChanges(
  table: AuditTable,
  action: AuditAction,
  oldData: AuditRecord | null,
  newData: AuditRecord | null,
): AuditChange[] {
  if (action === "UPDATE") {
    const before = oldData ?? {};
    const after = newData ?? {};
    return [...new Set([...Object.keys(before), ...Object.keys(after)])]
      .filter((f) => !IGNORED.has(f) && !(empty(before[f]) && empty(after[f])))
      .filter((f) => JSON.stringify(before[f]) !== JSON.stringify(after[f]))
      .map((field) => ({ field, from: before[field] ?? null, to: after[field] ?? null }));
  }
  const record = (action === "INSERT" ? newData : oldData) ?? {};
  return SUMMARY[table]
    .filter((f) => !empty(record[f]))
    .map((field) => (action === "INSERT" ? { field, from: null, to: record[field] } : { field, from: record[field], to: null }));
}

export type ValueKind = "vnd" | "jpy" | "percent" | "date" | "datetime" | "id" | "boolean" | "plain";

/**
 * Kiểu hiển thị của giá trị. fx_rate_jpy_vnd là tỷ giá (hoặc hệ số 1 ở chế độ VND), không phải tiền.
 * Cột giá vốn tên `*_jpy` giữ tiền theo tiền tệ của chứng từ (`currency` / `ref_cost_currency` / `cost_currency`
 * trong cùng bản ghi): ghi VND thì hiện ₫.
 */
export function valueKind(field: string, value: unknown, record?: AuditRecord | null): ValueKind {
  if (typeof value === "boolean") return "boolean";
  if (field === "fx_rate_jpy_vnd") return "plain";
  if (field.endsWith("_vnd")) return "vnd";
  if (field.endsWith("_jpy")) {
    const cur = record?.currency ?? record?.ref_cost_currency ?? record?.cost_currency;
    return cur === "VND" ? "vnd" : "jpy";
  }
  if (field.endsWith("_pct")) return "percent";
  if (typeof value === "string") {
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) return "id";
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return "date";
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:/.test(value)) return "datetime";
  }
  return "plain";
}
