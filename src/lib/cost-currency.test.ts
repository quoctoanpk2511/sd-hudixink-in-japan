import { describe, expect, it } from "vitest";
import { formatVND } from "./format";
import { costFactor, costSymbol, formatCost, formCostCurrency, parseCostCurrency, recordCurrency } from "./cost-currency";

describe("cost-currency", () => {
  it("parse mặc định VND", () => {
    expect(parseCostCurrency("JPY")).toBe("JPY");
    expect(parseCostCurrency("VND")).toBe("VND");
    expect(parseCostCurrency(null)).toBe("VND");
    expect(parseCostCurrency("usd")).toBe("VND");
    expect(parseCostCurrency(170)).toBe("VND");
  });
  it("formatCost theo tiền tệ", () => {
    expect(formatCost(1250000, "VND")).toBe(formatVND(1250000));
    expect(formatCost(1250000, "VND")).toMatch(/^1\.250\.000\s₫$/);
    expect(formatCost(1980, "JPY")).toBe("¥1,980");
    expect(formatCost(null, "VND")).toBe("—");
  });
  it("costFactor: VND = 1, JPY = tỷ giá", () => {
    expect(costFactor("VND", 170)).toBe(1);
    expect(costFactor("JPY", 170)).toBe(170);
  });
  it("costSymbol", () => {
    expect(costSymbol("VND")).toBe("₫");
    expect(costSymbol("JPY")).toBe("¥");
  });
  it("recordCurrency ưu tiên giá trị của bản ghi", () => {
    expect(recordCurrency("JPY", "VND")).toBe("JPY");
    expect(recordCurrency(null, "JPY")).toBe("JPY");
    expect(recordCurrency(undefined, "VND")).toBe("VND");
  });
});

describe("formCostCurrency", () => {
  it("đọc ô ẩn costCurrency; thiếu hoặc lạ thì undefined", () => {
    const fd = new FormData();
    expect(formCostCurrency(fd)).toBeUndefined();
    fd.set("costCurrency", "JPY");
    expect(formCostCurrency(fd)).toBe("JPY");
    fd.set("costCurrency", "USD");
    expect(formCostCurrency(fd)).toBeUndefined();
  });
});
