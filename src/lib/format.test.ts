import { describe, expect, it } from "vitest";
import { formatDate, formatJPY, formatPercent, formatVND } from "./format";

describe("format", () => {
  it("formatVND uses dots and NBSP + ₫", () => {
    expect(formatVND(1250000)).toBe("1.250.000 ₫");
    expect(formatVND(0)).toBe("0 ₫");
    expect(formatVND(999)).toBe("999 ₫");
    expect(formatVND(1000)).toBe("1.000 ₫");
    expect(formatVND(-1250000)).toBe("-1.250.000 ₫");
    expect(formatVND(1000.4)).toBe("1.000 ₫");
    expect(formatVND(null)).toBe("—");
    expect(formatVND(undefined)).toBe("—");
    expect(formatVND(NaN)).toBe("—");
  });
  it("formatJPY", () => {
    expect(formatJPY(1980)).toBe("¥1,980");
    expect(formatJPY(1234567)).toBe("¥1,234,567");
    expect(formatJPY(-500)).toBe("-¥500");
    expect(formatJPY(null)).toBe("—");
  });
  it("formatDate dd/MM/yyyy", () => {
    expect(formatDate(new Date(2026, 0, 5))).toBe("05/01/2026");
    expect(formatDate("2026-12-08")).toBe("08/12/2026");
    expect(formatDate("2026-12-08T10:00:00")).toBe("08/12/2026");
    expect(formatDate("garbage")).toBe("—");
    expect(formatDate(null)).toBe("—");
  });
  it("formatPercent", () => {
    expect(formatPercent(0.25)).toBe("25,0%");
    expect(formatPercent(0.1234, 2)).toBe("12,34%");
    expect(formatPercent(0, 0)).toBe("0%");
    expect(formatPercent(null)).toBe("—");
  });
});
