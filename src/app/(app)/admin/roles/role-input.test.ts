import { describe, expect, it } from "vitest";
import { MESSAGES } from "@/i18n/messages";
import { createTranslator } from "@/i18n/translate";
import { PERMISSIONS } from "@/lib/permissions";
import { moduleLabel, permissionLabel, roleLabel } from "../labels";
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
    expect(g.map((x) => [x.module, x.permissions.length])).toEqual([
      ["product", 2],
      ["order", 1],
    ]);
  });
});

describe("nhãn quyền / module / vai trò theo ngôn ngữ", () => {
  const vi = createTranslator(MESSAGES.vi);
  const en = createTranslator(MESSAGES.en);

  it("mọi mã quyền đều có nhãn ở cả hai ngôn ngữ (không rơi về mô tả DB)", () => {
    for (const code of PERMISSIONS) {
      expect(permissionLabel(code, "FALLBACK", vi)).not.toBe("FALLBACK");
      expect(permissionLabel(code, "FALLBACK", en)).not.toBe("FALLBACK");
    }
  });
  it("mã quyền lạ rơi về mô tả DB", () => {
    expect(permissionLabel("x.y", "Mô tả DB", vi)).toBe("Mô tả DB");
  });
  it("nhãn module", () => {
    expect(moduleLabel("product", vi)).toBe("Sản phẩm");
    expect(moduleLabel("order", en)).toBe("Sales orders");
    expect(moduleLabel("lạ", vi)).toBe("lạ");
  });
  it("vai trò hệ thống dịch, vai trò tự tạo giữ tên DB", () => {
    expect(roleLabel({ code: "admin_jp", name: "Admin JP" }, vi)).toBe("Quản trị Nhật");
    expect(roleLabel({ code: "admin_jp", name: "Admin JP" }, en)).toBe("Admin Japan");
    expect(roleLabel({ code: "kho_vn", name: "Thủ kho" }, en)).toBe("Thủ kho");
  });
});
