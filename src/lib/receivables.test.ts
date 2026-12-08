import { describe, expect, it } from "vitest";
import { agingBucket, agingDays, buildReminderText, paymentTransferContent, withRunningBalance } from "./receivables";
import { findBank } from "./banks";

describe("withRunningBalance", () => {
  it("sắp xếp, delivery trước payment cùng thời điểm, cộng dồn", () => {
    const r = withRunningBalance([
      { entry_at: "2026-01-02T00:00:00Z", kind: "payment" as const, debit_vnd: 0, credit_vnd: 300 },
      { entry_at: "2026-01-02T00:00:00Z", kind: "delivery" as const, debit_vnd: 1000, credit_vnd: 0 },
      { entry_at: "2026-01-01T00:00:00Z", kind: "deposit" as const, debit_vnd: 0, credit_vnd: 200 },
    ]);
    expect(r.map((e) => e.kind)).toEqual(["deposit", "delivery", "payment"]);
    expect(r.map((e) => e.balanceVnd)).toEqual([-200, 800, 500]);
  });
});

describe("paymentTransferContent", () => {
  it("chuẩn hoá", () => {
    expect(paymentTransferContent("HDX", "SO-0012")).toBe("HDX SO0012");
    expect(paymentTransferContent("hdx", "KH0003")).toBe("HDX KH0003");
  });
});

describe("buildReminderText", () => {
  it("có ngân hàng", () => {
    const t = buildReminderText({
      customerName: "Lan",
      balanceVnd: 1250000,
      transferContent: "HDX KH0003",
      bank: { shortName: "Vietcombank", accountNo: "001", accountName: "NGUYEN VAN A" },
      lines: [{ label: "SO-0012", amountVnd: 1250000 }],
    });
    expect(t).toContain("1.250.000");
    expect(t).toContain("Vietcombank");
    expect(t).toContain("HDX KH0003");
    expect(t).not.toMatch(/\bk\b/i);
  });
  it("không ngân hàng thì bỏ phần chuyển khoản", () => {
    const t = buildReminderText({ customerName: "Lan", balanceVnd: 5000, bank: null });
    expect(t).not.toContain("chuyển khoản");
    expect(t).toContain("Lan");
  });
});

describe("aging", () => {
  const now = new Date("2026-03-01T00:00:00Z");
  it("agingDays", () => {
    expect(agingDays("2026-02-20T00:00:00Z", now)).toBe(9);
    expect(agingDays(null, now)).toBeNull();
    expect(agingDays("2026-04-01T00:00:00Z", now)).toBe(0);
  });
  it("agingBucket", () => {
    expect([0, 7, 8, 30, 31, 60, 61].map(agingBucket)).toEqual(["0-7", "0-7", "8-30", "8-30", "31-60", "31-60", ">60"]);
  });
});

describe("findBank", () => {
  it("tìm theo BIN", () => {
    expect(findBank("970436")?.shortName).toBe("Vietcombank");
    expect(findBank("000000")).toBeNull();
  });
});
