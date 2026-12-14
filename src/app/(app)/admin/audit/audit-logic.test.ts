import { describe, expect, it } from "vitest";
import { auditChanges, isAuditTable, valueKind } from "./audit-logic";

describe("auditChanges", () => {
  it("sửa: chỉ trường đổi giá trị, bỏ trường kỹ thuật", () => {
    expect(
      auditChanges(
        "payments",
        "UPDATE",
        { id: "1", status: "POSTED", note: null, updated_at: "a" },
        { id: "1", status: "CANCELLED", note: "", updated_at: "b" },
      ),
    ).toEqual([{ field: "status", from: "POSTED", to: "CANCELLED" }]);
  });
  it("sửa về 0 hoặc về trống vẫn tính là đổi", () => {
    expect(auditChanges("sales_orders", "UPDATE", { deposit_pct: 10, note: "x" }, { deposit_pct: 0, note: null })).toEqual([
      { field: "deposit_pct", from: 10, to: 0 },
      { field: "note", from: "x", to: null },
    ]);
  });
  it("tạo / xoá: chỉ trường chính có giá trị", () => {
    const rec = { id: "1", kind: "deposit", amount_vnd: 5, method: null, note: "n" };
    expect(auditChanges("payments", "INSERT", null, rec)).toEqual([
      { field: "kind", from: null, to: "deposit" },
      { field: "amount_vnd", from: null, to: 5 },
    ]);
    expect(auditChanges("payments", "DELETE", rec, null)[1]).toEqual({ field: "amount_vnd", from: 5, to: null });
  });
});

describe("valueKind", () => {
  it("phân biệt tiền, tỷ giá, ngày, mã", () => {
    expect(valueKind("amount_vnd", 1)).toBe("vnd");
    expect(valueKind("fx_rate_jpy_vnd", 170)).toBe("plain");
    expect(valueKind("unit_cost_jpy", 1)).toBe("jpy");
    expect(valueKind("unit_cost_jpy", 1, { currency: "JPY" })).toBe("jpy");
    expect(valueKind("unit_cost_jpy", 250000, { currency: "VND" })).toBe("vnd");
    expect(valueKind("ref_cost_jpy", 250000, { ref_cost_currency: "VND" })).toBe("vnd");
    expect(valueKind("deposit_pct", 1)).toBe("percent");
    expect(valueKind("ship_date", "2026-12-10")).toBe("date");
    expect(valueKind("paid_at", "2026-12-10T06:30:00+00:00")).toBe("datetime");
    expect(valueKind("is_active", false)).toBe("boolean");
    expect(valueKind("vendor_id", "41bcba75-479a-4a9b-8380-acc37378ac2b")).toBe("id");
  });
});

it("isAuditTable chặn giá trị lạ từ URL", () => {
  expect(isAuditTable("payments")).toBe(true);
  expect(isAuditTable("x")).toBe(false);
  expect(isAuditTable(undefined)).toBe(false);
});
