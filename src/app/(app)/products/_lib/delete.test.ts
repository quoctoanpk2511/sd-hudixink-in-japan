import { describe, expect, it } from "vitest";
import { deleteRecordSchema } from "./delete";

describe("deleteRecordSchema", () => {
  const schema = deleteRecordSchema("sản phẩm");
  it("nhận GUID hợp lệ", () => {
    const id = "6f1c1d2e-3a4b-4c5d-8e9f-0a1b2c3d4e5f";
    expect(schema.parse({ id })).toEqual({ id });
  });
  it("từ chối mã rỗng, thiếu hoặc không phải GUID", () => {
    for (const bad of [{ id: "" }, {}, { id: "abc" }, { id: "1; drop table products" }]) {
      const r = schema.safeParse(bad);
      expect(r.success).toBe(false);
    }
  });
  it("báo lỗi kèm tên đối tượng", () => {
    const r = schema.safeParse({ id: "x" });
    expect(!r.success && r.error.issues[0].message).toContain("sản phẩm");
  });
});
