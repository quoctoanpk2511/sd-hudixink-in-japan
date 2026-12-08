import { z } from "zod";
import { optionalText, requiredText } from "@/lib/schemas";

export const createRoleSchema = z.object({
  code: z
    .string({ error: "Vui lòng nhập mã vai trò" })
    .trim()
    .toLowerCase()
    .regex(/^[a-z][a-z0-9_]*$/, { error: "Mã chỉ gồm chữ thường, số, dấu gạch dưới và bắt đầu bằng chữ" })
    .max(40, { error: "Mã tối đa 40 ký tự" }),
  name: requiredText("tên vai trò", 100),
  description: optionalText(300),
});

export const MODULE_LABEL: Record<string, string> = {
  product: "Sản phẩm",
  customer: "Khách hàng",
  vendor: "Người bán",
  carrier: "Vận chuyển",
  order: "Đơn hàng",
  purchase: "Mua hàng",
  batch: "Đợt hàng",
  status: "Trạng thái dòng đơn",
  quote: "Báo giá",
  finance: "Tài chính",
  payment: "Thanh toán",
  report: "Báo cáo",
  settings: "Cài đặt",
  admin: "Quản trị",
};

export type PermissionRow = { code: string; module: string; description: string };
export type ModuleGroup = { module: string; label: string; permissions: PermissionRow[] };

/** Nhóm quyền theo module, giữ thứ tự xuất hiện. */
export function groupPermissions(perms: readonly PermissionRow[]): ModuleGroup[] {
  const groups = new Map<string, ModuleGroup>();
  for (const p of perms) {
    let g = groups.get(p.module);
    if (!g) {
      g = { module: p.module, label: MODULE_LABEL[p.module] ?? p.module, permissions: [] };
      groups.set(p.module, g);
    }
    g.permissions.push(p);
  }
  return [...groups.values()];
}
