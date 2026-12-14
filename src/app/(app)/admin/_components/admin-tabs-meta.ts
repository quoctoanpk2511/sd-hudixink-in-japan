import type { Permission } from "@/lib/permissions";

export type AdminTabKey = "users" | "roles" | "audit";

/** Các trang quản trị và quyền cần để mở (trùng với kiểm tra trong từng trang). */
export const ADMIN_TABS: readonly { key: AdminTabKey; href: string; permission: Permission }[] = [
  { key: "users", href: "/admin/users", permission: "user.manage" },
  { key: "roles", href: "/admin/roles", permission: "role.manage" },
  { key: "audit", href: "/admin/audit", permission: "user.manage" },
];

/** Tab người xem được mở; không có quyền thì tab bị ẩn hẳn. */
export function allowedAdminTabs(has: (p: Permission) => boolean) {
  return ADMIN_TABS.filter((tab) => has(tab.permission));
}
