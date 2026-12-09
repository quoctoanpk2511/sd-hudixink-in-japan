import { describe, expect, it } from "vitest";
import { BALANCE_RULE, PERMISSIONS, hasPermission } from "./permissions";

describe("hasPermission", () => {
  it("no rule -> allowed", () => {
    expect(hasPermission([], undefined)).toBe(true);
  });
  it("single permission", () => {
    expect(hasPermission(["order.read"], "order.read")).toBe(true);
    expect(hasPermission(["order.read"], "order.create")).toBe(false);
    expect(hasPermission([], "order.read")).toBe(false);
  });
  it("anyOf", () => {
    const rule = { anyOf: ["report.profit", "finance.view_profit"] } as const;
    expect(hasPermission(["finance.view_profit"], rule)).toBe(true);
    expect(hasPermission(["order.read"], rule)).toBe(false);
    expect(hasPermission([], { anyOf: [] })).toBe(false);
  });
  it("allOf", () => {
    const rule = { allOf: ["payment.read", "finance.view_price"] } as const;
    expect(hasPermission(["payment.read", "finance.view_price"], rule)).toBe(true);
    expect(hasPermission(["payment.read"], rule)).toBe(false);
    expect(hasPermission(["finance.view_price"], rule)).toBe(false);
    expect(hasPermission(["order.read"], { allOf: [] })).toBe(false);
  });
  it("BALANCE_RULE cần cả xem thanh toán và xem giá bán", () => {
    expect(hasPermission(["payment.read"], BALANCE_RULE)).toBe(false);
    expect(hasPermission(["payment.read", "finance.view_price"], BALANCE_RULE)).toBe(true);
  });
  it("permission codes are unique", () => {
    expect(new Set(PERMISSIONS).size).toBe(PERMISSIONS.length);
  });
});
