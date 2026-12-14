import { describe, expect, it } from "vitest";
import {
  assignBatchSchema,
  createOrderSchema,
  createPurchaseSchema,
  createUserSchema,
  customerSchema,
  fxRateSchema,
  quoteItemsSchema,
  recordItemCostSchema,
  recordPaymentSchema,
  setItemsStatusSchema,
} from "./index";

const U1 = "11111111-1111-4111-8111-111111111111";
const U2 = "22222222-2222-4222-8222-222222222222";

describe("common behaviors", () => {
  it("customer: trim, rỗng -> null", () => {
    const r = customerSchema.parse({ name: "  Chị Xuân ", phone: "  ", zalo: "", markupPct: "" });
    expect(r.name).toBe("Chị Xuân");
    expect(r.phone).toBeNull();
    expect(r.zalo).toBeNull();
    expect(r.markupPct).toBeNull();
    expect(r.groupCode).toBe("retail");
  });
  it("customer: tên bắt buộc", () => {
    const r = customerSchema.safeParse({ name: "   " });
    expect(r.success).toBe(false);
  });
});

describe("order", () => {
  const base = { customerId: U1, orderDate: "2026-12-08", items: [{ requestedText: " 1 kem ", qty: "2" }] };
  it("hợp lệ, ép kiểu qty, mặc định kênh", () => {
    const r = createOrderSchema.parse(base);
    expect(r.items[0]).toMatchObject({ requestedText: "1 kem", qty: 2, variantId: null, note: null });
    expect(r.channel).toBe("zalo");
    expect(r.depositPct).toBeNull();
  });
  it("từ chối đơn không có dòng, qty 0, ngày sai", () => {
    expect(createOrderSchema.safeParse({ ...base, items: [] }).success).toBe(false);
    expect(createOrderSchema.safeParse({ ...base, items: [{ requestedText: "x", qty: 0 }] }).success).toBe(false);
    expect(createOrderSchema.safeParse({ ...base, orderDate: "08/12/2026" }).success).toBe(false);
  });
  it("huỷ / trả hàng bắt buộc lý do", () => {
    expect(setItemsStatusSchema.safeParse({ itemIds: [U1], status: "CANCELLED" }).success).toBe(false);
    expect(setItemsStatusSchema.safeParse({ itemIds: [U1], status: "CANCELLED", note: "Khách bỏ" }).success).toBe(true);
    expect(setItemsStatusSchema.safeParse({ itemIds: [U1], status: "PACKED" }).success).toBe(true);
    expect(setItemsStatusSchema.safeParse({ itemIds: [U1], status: "BOGUS" }).success).toBe(false);
  });
  it("gán đợt: batchId null để gỡ", () => {
    expect(assignBatchSchema.parse({ itemIds: [U1], batchId: "" }).batchId).toBeNull();
  });
});

describe("tiền", () => {
  it("purchase: JPY nguyên không âm", () => {
    const ok = createPurchaseSchema.safeParse({
      vendorId: U1,
      purchaseDate: "2026-12-08",
      items: [{ orderItemId: U2, qty: 1, unitCostJpy: "1980" }],
    });
    expect(ok.success).toBe(true);
    for (const bad of [-1, 1.5, "abc", ""]) {
      expect(
        createPurchaseSchema.safeParse({
          vendorId: U1,
          purchaseDate: "2026-12-08",
          items: [{ orderItemId: U2, qty: 1, unitCostJpy: bad }],
        }).success,
      ).toBe(false);
    }
  });
  it("purchase: người bán là tuỳ chọn", () => {
    const base = { purchaseDate: "2026-12-08", items: [{ orderItemId: U2, qty: 1, unitCostJpy: "250000" }] };
    expect(createPurchaseSchema.safeParse(base).success).toBe(true);
    expect(createPurchaseSchema.safeParse({ ...base, vendorId: "" }).success).toBe(true);
    expect(createPurchaseSchema.safeParse({ ...base, vendorId: "x" }).success).toBe(false);
  });
  it("recordItemCost: người bán và ngày tuỳ chọn, giá bắt buộc", () => {
    expect(recordItemCostSchema.safeParse({ orderItemId: U2, unitCost: "250000", vendorId: "", purchaseDate: "" }).success).toBe(true);
    expect(recordItemCostSchema.safeParse({ orderItemId: U2, unitCost: "250000", purchaseDate: "2026-12-08" }).success).toBe(true);
    expect(recordItemCostSchema.safeParse({ orderItemId: U2, unitCost: "" }).success).toBe(false);
    expect(recordItemCostSchema.safeParse({ orderItemId: U2, unitCost: "-1" }).success).toBe(false);
  });
  it("quote: giá nguyên >= 0", () => {
    expect(quoteItemsSchema.safeParse({ items: [{ orderItemId: U1, unitPriceVnd: 455000 }] }).success).toBe(true);
    expect(quoteItemsSchema.safeParse({ items: [{ orderItemId: U1, unitPriceVnd: -5 }] }).success).toBe(false);
    expect(quoteItemsSchema.safeParse({ items: [] }).success).toBe(false);
  });
  it("payment: tổng phân bổ <= số tiền", () => {
    const base = { customerId: U1, amountVnd: 1000, paidAt: "2026-12-08T10:00:00Z", kind: "payment", method: "cash" };
    expect(recordPaymentSchema.safeParse({ ...base, allocations: [{ salesOrderId: U2, amountVnd: 1000 }] }).success).toBe(true);
    expect(recordPaymentSchema.safeParse({ ...base, allocations: [{ salesOrderId: U2, amountVnd: 1001 }] }).success).toBe(false);
    expect(recordPaymentSchema.safeParse({ ...base, amountVnd: 0 }).success).toBe(false);
  });
  it("tỷ giá", () => {
    expect(fxRateSchema.parse({ fxRate: "170,5" }).fxRate).toBe(170.5);
    expect(fxRateSchema.safeParse({ fxRate: 0 }).success).toBe(false);
    expect(fxRateSchema.safeParse({ fxRate: 170.12345 }).success).toBe(false);
  });
});

describe("user", () => {
  it("email, mật khẩu, vai trò", () => {
    const ok = { email: "a@b.vn", password: "12345678", fullName: "A", region: "", roleCodes: ["admin_vn"] };
    expect(createUserSchema.parse(ok).region).toBeNull();
    expect(createUserSchema.safeParse({ ...ok, email: "x" }).success).toBe(false);
    expect(createUserSchema.safeParse({ ...ok, password: "123" }).success).toBe(false);
    expect(createUserSchema.safeParse({ ...ok, roleCodes: [] }).success).toBe(false);
  });
});
