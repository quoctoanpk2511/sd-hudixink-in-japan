import { describe, expect, it } from "vitest";
import {
  defaultAllocations,
  recordPaymentFormToInput,
  validateAllocations,
  compactAllocations,
  isAwaitingDeposit,
  depositShortfall,
  type AllocatableOrder,
} from "./payment-logic";
import { recordPaymentSchema } from "@/lib/schemas/payment";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const CUS = "33333333-3333-4333-8333-333333333333";

const orders: AllocatableOrder[] = [
  { id: B, soNumber: "SO-2", orderDate: "2026-12-05", quotedTotalVnd: 1_000_000, depositRequiredVnd: 500_000, depositReceivedVnd: 0 },
  { id: A, soNumber: "SO-1", orderDate: "2026-12-01", quotedTotalVnd: 400_000, depositRequiredVnd: 200_000, depositReceivedVnd: 150_000 },
];

describe("defaultAllocations", () => {
  it("dồn hết cho đơn được chọn", () => {
    expect(defaultAllocations(900_000, orders, "payment", B)).toEqual([{ salesOrderId: B, amountVnd: 900_000 }]);
  });
  it("một đơn duy nhất thì dồn cho đơn đó", () => {
    expect(defaultAllocations(10_000, [orders[0]], "payment")).toEqual([{ salesOrderId: B, amountVnd: 10_000 }]);
  });
  it("cọc: đơn cũ nhất trước, tối đa phần cọc còn thiếu, phần dư để chưa phân bổ", () => {
    expect(defaultAllocations(300_000, orders, "deposit")).toEqual([
      { salesOrderId: A, amountVnd: 50_000 },
      { salesOrderId: B, amountVnd: 250_000 },
    ]);
    expect(defaultAllocations(9_000_000, orders, "deposit")).toEqual([
      { salesOrderId: A, amountVnd: 50_000 },
      { salesOrderId: B, amountVnd: 500_000 },
    ]);
  });
  it("số tiền không hợp lệ hoặc không có đơn", () => {
    expect(defaultAllocations(0, orders, "payment")).toEqual([]);
    expect(defaultAllocations(100, [], "payment")).toEqual([]);
  });
});

describe("validateAllocations", () => {
  it("hợp lệ khi tổng <= số tiền", () => {
    expect(validateAllocations(100, [{ salesOrderId: A, amountVnd: 60 }, { salesOrderId: B, amountVnd: 40 }])).toBeNull();
  });
  it("vượt số tiền", () => {
    expect(validateAllocations(100, [{ salesOrderId: A, amountVnd: 101 }])).toBe("payments.error.allocExceeds");
  });
  it("trùng đơn / số âm", () => {
    expect(validateAllocations(100, [{ salesOrderId: A, amountVnd: 1 }, { salesOrderId: A, amountVnd: 1 }])).not.toBeNull();
    expect(validateAllocations(100, [{ salesOrderId: A, amountVnd: -1 }])).not.toBeNull();
  });
  it("compact bỏ dòng 0", () => {
    expect(compactAllocations([{ salesOrderId: A, amountVnd: 0 }, { salesOrderId: B, amountVnd: 5 }])).toEqual([
      { salesOrderId: B, amountVnd: 5 },
    ]);
  });
});

describe("isAwaitingDeposit", () => {
  it("cọc yêu cầu > đã nhận", () => {
    expect(isAwaitingDeposit(orders[0])).toBe(true);
    expect(isAwaitingDeposit({ depositRequiredVnd: 100, depositReceivedVnd: 100 })).toBe(false);
  });
});

describe("recordPaymentFormToInput", () => {
  it("map FormData và qua được schema", () => {
    const fd = new FormData();
    fd.set("customerId", CUS);
    fd.set("amountVnd", "300000");
    fd.set("kind", "deposit");
    fd.set("method", "momo");
    fd.set("paidAt", "2026-12-08T10:30");
    fd.set("reference", "  MM123 ");
    fd.set("note", "");
    fd.set("allocations", JSON.stringify([{ salesOrderId: A, amountVnd: 300000 }]));
    const parsed = recordPaymentSchema.safeParse(recordPaymentFormToInput(fd));
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.reference).toBe("MM123");
      expect(parsed.data.note).toBeNull();
      expect(parsed.data.allocations).toHaveLength(1);
      expect(Number.isNaN(Date.parse(parsed.data.paidAt))).toBe(false);
    }
  });
  it("JSON phân bổ hỏng -> không phân bổ", () => {
    const fd = new FormData();
    fd.set("allocations", "{oops");
    expect(recordPaymentFormToInput(fd).allocations).toEqual([]);
  });
});

describe("giá bán bị ẩn (null)", () => {
  const hidden = { id: A, soNumber: "SO-1", orderDate: "2026-12-01", quotedTotalVnd: null, depositRequiredVnd: null, depositReceivedVnd: 0 };
  it("không coi là chờ cọc, không tính thiếu cọc", () => {
    expect(isAwaitingDeposit(hidden)).toBe(false);
    expect(depositShortfall(hidden)).toBe(0);
  });
  it("nhiều đơn: không tự phân bổ vào đơn không rõ giá", () => {
    expect(defaultAllocations(100_000, [hidden, { ...hidden, id: B, soNumber: "SO-2" }], "payment")).toEqual([]);
  });
});
