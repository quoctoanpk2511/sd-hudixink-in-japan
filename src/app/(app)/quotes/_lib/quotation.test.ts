import { describe, expect, it } from "vitest";
import { buildQuotationText, isQuotationExpired, quotationActions } from "./quotation";
import { quotationSchema } from "./schemas";

const uuid = "11111111-1111-4111-8111-111111111111";
const item = { requestedText: "Curel", variantId: "", qty: "2", estUnitCostJpy: "", unitPriceVnd: "320000", note: "" };
const base = {
  quotationId: "",
  customerId: uuid,
  ownerId: uuid,
  quoteDate: "2026-12-11",
  validUntil: "",
  channel: "zalo",
  depositPct: "",
  note: "",
  items: [item],
};

describe("quotationSchema", () => {
  it("chuẩn hoá ô trống thành null", () => {
    const r = quotationSchema.parse(base);
    expect(r).toMatchObject({ quotationId: null, validUntil: null, depositPct: null });
    expect(r.items[0]).toMatchObject({ variantId: null, qty: 2, estUnitCostJpy: null, unitPriceVnd: 320000 });
  });
  it("chặn hiệu lực trước ngày báo giá, báo giá rỗng, giá âm, % cọc quá 100", () => {
    expect(quotationSchema.safeParse({ ...base, validUntil: "2026-12-10" }).success).toBe(false);
    expect(quotationSchema.safeParse({ ...base, validUntil: "2026-12-11" }).success).toBe(true);
    expect(quotationSchema.safeParse({ ...base, items: [] }).success).toBe(false);
    expect(quotationSchema.safeParse({ ...base, items: [{ ...item, unitPriceVnd: "-1" }] }).success).toBe(false);
    expect(quotationSchema.safeParse({ ...base, depositPct: "101" }).success).toBe(false);
  });
});

describe("quotationActions", () => {
  it("theo trạng thái", () => {
    expect(quotationActions("DRAFT")).toEqual({ edit: true, send: true, convert: true, reject: true, cancel: true, reopen: false });
    expect(quotationActions("SENT").send).toBe(false);
    expect(quotationActions("REJECTED")).toMatchObject({ edit: false, convert: false, cancel: true, reopen: true });
    for (const s of ["CONVERTED", "CANCELLED"]) expect(Object.values(quotationActions(s)).some(Boolean)).toBe(false);
  });
});

describe("isQuotationExpired", () => {
  it("chỉ tính báo giá còn mở và sau ngày cuối", () => {
    expect(isQuotationExpired("SENT", "2026-12-10", "2026-12-11")).toBe(true);
    expect(isQuotationExpired("SENT", "2026-12-11", "2026-12-11")).toBe(false);
    expect(isQuotationExpired("CONVERTED", "2026-12-10", "2026-12-11")).toBe(false);
    expect(isQuotationExpired("DRAFT", null, "2026-12-11")).toBe(false);
  });
});

describe("buildQuotationText", () => {
  it("bỏ mục chưa giá, ghi ngày hiệu lực", () => {
    const lines = [
      { name: "Curel", qty: 2, unitPrice: 320000 },
      { name: "Chưa giá", qty: 1, unitPrice: null },
    ];
    const text = buildQuotationText({ customerName: "Chị Xuân", qtNumber: "QT-2026-0001", validUntil: "2026-12-20", lines });
    expect(text).toContain("Chị Xuân ơi, báo giá QT-2026-0001: 2 Curel");
    expect(text).not.toContain("Chưa giá");
    expect(text).toMatch(/Giá áp dụng đến 20\/12\/2026\.$/);
    expect(buildQuotationText({ customerName: "A", qtNumber: "Q", validUntil: null, lines: [lines[1]] })).toBe("");
  });
});
