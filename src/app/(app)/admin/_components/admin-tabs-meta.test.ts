import { describe, expect, it } from "vitest";
import type { Permission } from "@/lib/permissions";
import { allowedAdminTabs } from "./admin-tabs-meta";

const keys = (perms: Permission[]) => allowedAdminTabs((p) => perms.includes(p)).map((t) => t.key);

describe("admin tabs theo quyền", () => {
  it("không có quyền quản trị: không thấy tab nào", () => {
    expect(keys(["order.read", "settings.markup"])).toEqual([]);
  });
  it("user.manage: Người dùng + Nhật ký; role.manage: thêm Vai trò", () => {
    expect(keys(["user.manage"])).toEqual(["users", "audit"]);
    expect(keys(["user.manage", "role.manage"])).toEqual(["users", "roles", "audit"]);
    expect(keys(["role.manage"])).toEqual(["roles"]);
  });
});
