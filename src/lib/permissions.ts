/**
 * Danh sách mã quyền. Phải khớp với bảng public.permissions
 * (supabase/migrations/*_reference_data.sql).
 */
export const PERMISSIONS = [
  "product.read",
  "product.write",
  "product.delete",
  "customer.read",
  "customer.write",
  "customer.delete",
  "vendor.write",
  "vendor.delete",
  "carrier.write",
  "carrier.delete",
  "order.read",
  "order.create",
  "order.update",
  "order.cancel",
  "order.delete",
  "purchase.write",
  "batch.write",
  "batch.close",
  "status.jp",
  "status.vn",
  "quote.write",
  "quote.accept",
  "finance.view_cost",
  "finance.view_profit",
  "finance.view_price",
  "payment.read",
  "payment.write",
  "report.revenue",
  "report.profit",
  "settings.fx",
  "settings.markup",
  "settings.write",
  "user.manage",
  "role.manage",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export type PermissionRule =
  | Permission
  | { anyOf: readonly Permission[] }
  | { allOf: readonly Permission[] };

export function hasPermission(granted: readonly string[], rule: PermissionRule | undefined) {
  if (!rule) return true;
  if (typeof rule === "string") return granted.includes(rule);
  if ("allOf" in rule) return rule.allOf.length > 0 && rule.allOf.every((p) => granted.includes(p));
  return rule.anyOf.some((p) => granted.includes(p));
}

/**
 * Công nợ / số dư khách được tính từ giá bán, nên cần cả quyền xem thanh toán lẫn quyền xem giá bán.
 * Thiếu finance.view_price thì DB trả null; ẩn hẳn màn thay vì hiện số 0 sai.
 */
export const BALANCE_RULE = { allOf: ["payment.read", "finance.view_price"] } as const satisfies PermissionRule;

/** Sao lưu toàn bộ dữ liệu: cần đủ quyền xem, nếu thiếu thì RLS lọc bớt và file bị thiếu mà không ai biết. */
export const BACKUP_RULE = {
  allOf: [
    "user.manage",
    "settings.write",
    "finance.view_cost",
    "finance.view_price",
    "finance.view_profit",
    "payment.read",
    "order.read",
    "product.read",
    "customer.read",
  ],
} as const satisfies PermissionRule;
