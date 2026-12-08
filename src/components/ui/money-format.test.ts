import { describe, expect, it } from "vitest";
import { digitsOnly, formatMoneyDigits, parseMoney } from "./money-format";

describe("money-format", () => {
  it("giữ chữ số và bỏ số 0 đầu", () => {
    expect(digitsOnly("0012a3")).toBe("123");
    expect(digitsOnly("0")).toBe("0");
    expect(digitsOnly("abc")).toBe("");
  });
  it("ngăn nghìn bằng dấu chấm", () => {
    expect(formatMoneyDigits("1250000")).toBe("1.250.000");
    expect(formatMoneyDigits("1.250.0")).toBe("12.500");
    expect(formatMoneyDigits("999")).toBe("999");
    expect(formatMoneyDigits("")).toBe("");
  });
  it("parse về số nguyên", () => {
    expect(parseMoney("1.250.000 ₫")).toBe(1250000);
    expect(parseMoney("")).toBeNull();
    expect(parseMoney("0")).toBe(0);
  });
});
