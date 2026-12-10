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

export type PermissionRow = { code: string; module: string; description: string };
/** `module` là mã module; nhãn theo ngôn ngữ lấy qua moduleLabel() (../labels). */
export type ModuleGroup = { module: string; permissions: PermissionRow[] };

/** Nhóm quyền theo module, giữ thứ tự xuất hiện. */
export function groupPermissions(perms: readonly PermissionRow[]): ModuleGroup[] {
  const groups = new Map<string, ModuleGroup>();
  for (const p of perms) {
    let g = groups.get(p.module);
    if (!g) {
      g = { module: p.module, permissions: [] };
      groups.set(p.module, g);
    }
    g.permissions.push(p);
  }
  return [...groups.values()];
}
