import { describe, expect, it } from "vitest";
import { PERMISSIONS, hasPermission } from "./permissions";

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
  it("permission codes are unique", () => {
    expect(new Set(PERMISSIONS).size).toBe(PERMISSIONS.length);
  });
});
