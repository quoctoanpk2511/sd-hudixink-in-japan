import { describe, expect, it } from "vitest";
import { createUserSchema } from "@/lib/schemas";
import { editUserSchema, setActiveSchema, userFormToObject } from "./user-input";

function form(entries: [string, string][]) {
  const fd = new FormData();
  for (const [k, v] of entries) fd.append(k, v);
  return fd;
}

describe("userFormToObject", () => {
  it("gom roleCodes thành mảng, các trường khác lấy giá trị cuối", () => {
    const o = userFormToObject(
      form([
        ["email", "a@b.vn"],
        ["roleCodes", "admin_jp"],
        ["roleCodes", "admin_vn"],
      ]),
    );
    expect(o).toEqual({ email: "a@b.vn", roleCodes: ["admin_jp", "admin_vn"] });
  });
  it("thiếu roleCodes -> mảng rỗng (bị schema từ chối)", () => {
    const o = userFormToObject(form([["email", "a@b.vn"]]));
    expect(createUserSchema.safeParse({ ...o, password: "12345678", fullName: "A" }).success).toBe(false);
  });
});

describe("schemas", () => {
  it("tạo tài khoản hợp lệ", () => {
    const o = userFormToObject(
      form([
        ["email", "jp@hudixink.vn"],
        ["password", "matkhau123"],
        ["fullName", "  Admin JP "],
        ["region", "JP"],
        ["roleCodes", "admin_jp"],
      ]),
    );
    const r = createUserSchema.safeParse(o);
    expect(r.success && r.data.fullName).toBe("Admin JP");
  });
  it("mật khẩu ngắn bị từ chối", () => {
    const r = createUserSchema.safeParse({ email: "a@b.vn", password: "123", fullName: "A", roleCodes: ["x"] });
    expect(r.success).toBe(false);
  });
  it("sửa người dùng; setActive nhận chuỗi", () => {
    const id = "0b9b6d6e-0d7e-4f0a-8f59-4b1b8b7c1a11";
    expect(editUserSchema.safeParse({ userId: id, fullName: "A", region: "", roleCodes: ["x"] }).success).toBe(true);
    const r = setActiveSchema.safeParse({ userId: id, isActive: "false" });
    expect(r.success && r.data.isActive).toBe(false);
  });
});
