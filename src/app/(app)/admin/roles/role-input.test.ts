import { describe, expect, it } from "vitest";
import { createRoleSchema, groupPermissions } from "./role-input";

describe("createRoleSchema", () => {
  it("chuẩn hoá mã và chuỗi rỗng thành null", () => {
    const r = createRoleSchema.safeParse({ code: " Kho_VN ", name: " Thủ kho ", description: "  " });
    expect(r.success && r.data).toEqual({ code: "kho_vn", name: "Thủ kho", description: null });
  });
  it("từ chối mã sai định dạng", () => {
    expect(createRoleSchema.safeParse({ code: "1abc", name: "A" }).success).toBe(false);
    expect(createRoleSchema.safeParse({ code: "a b", name: "A" }).success).toBe(false);
  });
});

describe("groupPermissions", () => {
  it("nhóm theo module và giữ thứ tự", () => {
    const g = groupPermissions([
      { code: "product.read", module: "product", description: "a" },
      { code: "order.read", module: "order", description: "b" },
      { code: "product.write", module: "product", description: "c" },
    ]);
    expect(g.map((x) => [x.label, x.permissions.length])).toEqual([
      ["Sản phẩm", 2],
      ["Đơn hàng", 1],
    ]);
  });
});
