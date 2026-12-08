import { describe, expect, it } from "vitest";
import { firstParam, formToObject, isUuid, normalizeAlias, sanitizeSearch } from "./form-data";

function fd(entries: [string, string][]) {
  const f = new FormData();
  for (const [k, v] of entries) f.append(k, v);
  return f;
}

describe("formToObject", () => {
  it("lấy giá trị cuối cho field thường", () => {
    expect(formToObject(fd([["a", "1"], ["a", "2"]]))).toEqual({ a: "2" });
  });
  it("field mảng luôn là mảng, vắng mặt là []", () => {
    expect(formToObject(fd([["r", "liquid"], ["r", "battery"]]), { arrays: ["r"] })).toEqual({ r: ["liquid", "battery"] });
    expect(formToObject(fd([]), { arrays: ["r"] })).toEqual({ r: [] });
    expect(formToObject(fd([["r", "liquid"]]), { arrays: ["r"] })).toEqual({ r: ["liquid"] });
  });
  it("checkbox: vắng mặt hoặc hidden false = false; on = true", () => {
    const opts = { bools: ["isActive"] };
    expect(formToObject(fd([]), opts)).toEqual({ isActive: false });
    expect(formToObject(fd([["isActive", "false"]]), opts)).toEqual({ isActive: false });
    expect(formToObject(fd([["isActive", "false"], ["isActive", "on"]]), opts)).toEqual({ isActive: true });
  });
});

describe("normalizeAlias", () => {
  it("chữ thường, gọn khoảng trắng", () => {
    expect(normalizeAlias("  KCN   Elixir ")).toBe("kcn elixir");
    expect(normalizeAlias("Majorlica")).toBe("majorlica");
    expect(normalizeAlias("KEM CHỐNG NẮNG")).toBe("kem chống nắng");
  });
});

describe("sanitizeSearch", () => {
  it("bỏ ký tự đặc biệt của bộ lọc", () => {
    expect(sanitizeSearch("a,b)(c%_d")).toBe("a b c d");
    expect(sanitizeSearch("  hada  labo ")).toBe("hada labo");
    expect(sanitizeSearch(null)).toBe("");
  });
  it("giới hạn độ dài", () => {
    expect(sanitizeSearch("x".repeat(500)).length).toBe(100);
  });
});

describe("firstParam / isUuid", () => {
  it("firstParam", () => {
    expect(firstParam(["a", "b"])).toBe("a");
    expect(firstParam(undefined)).toBe("");
    expect(firstParam("x")).toBe("x");
  });
  it("isUuid", () => {
    expect(isUuid("3f2b8c1e-1a2b-4c3d-8e9f-0a1b2c3d4e5f")).toBe(true);
    expect(isUuid("new")).toBe(false);
  });
});
