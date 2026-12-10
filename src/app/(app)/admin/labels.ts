import type { Messages } from "@/i18n/messages";
import type { Translator } from "@/i18n/translate";
import { PERMISSIONS } from "@/lib/permissions";

const SYSTEM_ROLES = ["super_admin", "admin_jp", "admin_vn"] as const;
const MODULES = [
  "product",
  "customer",
  "vendor",
  "carrier",
  "order",
  "purchase",
  "batch",
  "status",
  "quote",
  "finance",
  "payment",
  "report",
  "settings",
  "admin",
] as const;

/** Tên vai trò: vai trò hệ thống dịch theo ngôn ngữ, vai trò tự tạo dùng tên trong DB. */
export function roleLabel(role: { code: string; name: string }, t: Translator<Messages>): string {
  return (SYSTEM_ROLES as readonly string[]).includes(role.code) ? t(`role.${role.code as (typeof SYSTEM_ROLES)[number]}`) : role.name;
}

/** Nhãn module quyền; module lạ giữ nguyên mã. */
export function moduleLabel(module: string, t: Translator<Messages>): string {
  return (MODULES as readonly string[]).includes(module) ? t(`admin.module.${module as (typeof MODULES)[number]}`) : module;
}

/** Nhãn quyền theo ngôn ngữ (khoá = mã quyền đổi "." thành "_"); mã lạ rơi về mô tả trong DB. */
export function permissionLabel(code: string, fallback: string, t: Translator<Messages>): string {
  return (PERMISSIONS as readonly string[]).includes(code)
    ? t(`admin.perm.${code.replace(".", "_") as PermKey}`)
    : fallback;
}

type PermKey = {
  [K in (typeof PERMISSIONS)[number]]: K extends `${infer A}.${infer B}` ? `${A}_${B}` : never;
}[(typeof PERMISSIONS)[number]];
