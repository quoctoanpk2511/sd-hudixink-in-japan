/**
 * Danh sách mã quyền. Phải khớp với bảng public.permissions
 * (supabase/migrations/*_reference_data.sql).
 */
export const PERMISSIONS = [
  "product.read",
  "product.write",
  "customer.read",
  "customer.write",
  "vendor.write",
  "carrier.write",
  "order.read",
  "order.create",
  "order.update",
  "order.cancel",
  "purchase.write",
  "batch.write",
  "batch.close",
  "status.jp",
  "status.vn",
  "quote.write",
  "quote.accept",
  "finance.view_cost",
  "finance.view_profit",
  "payment.read",
  "payment.write",
  "report.revenue",
  "report.profit",
  "settings.fx",
  "settings.write",
  "user.manage",
  "role.manage",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export type PermissionRule = Permission | { anyOf: readonly Permission[] };

export function hasPermission(granted: readonly string[], rule: PermissionRule | undefined) {
  if (!rule) return true;
  if (typeof rule === "string") return granted.includes(rule);
  return rule.anyOf.some((p) => granted.includes(p));
}
