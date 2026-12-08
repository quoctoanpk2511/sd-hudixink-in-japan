import { describe, expect, it } from "vitest";
import { buildHref } from "./query-string";

describe("buildHref", () => {
  it("giữ param cũ và ghi đè param mới", () => {
    expect(buildHref("/orders", { q: "kem", page: "3" }, { page: "1" })).toBe("/orders?q=kem&page=1");
  });
  it("bỏ giá trị rỗng / undefined", () => {
    expect(buildHref("/orders", { q: "kem", tab: "a" }, { q: "", tab: undefined })).toBe("/orders");
  });
  it("mã hoá ký tự đặc biệt", () => {
    expect(buildHref("/c", {}, { q: "a&b c" })).toBe("/c?q=a%26b+c");
  });
});
