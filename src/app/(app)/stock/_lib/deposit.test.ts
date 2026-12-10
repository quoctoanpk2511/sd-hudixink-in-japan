import { describe, expect, it } from "vitest";
import { heldMoneyByOrder } from "./deposit";

describe("heldMoneyByOrder", () => {
  it("cộng phiếu thu, trừ hoàn tiền", () => {
    const m = heldMoneyByOrder(
      [
        { salesOrderId: "a", amountVnd: 500000, kind: "deposit" },
        { salesOrderId: "a", amountVnd: 200000, kind: "payment" },
        { salesOrderId: "a", amountVnd: 100000, kind: "refund" },
      ],
      [{ salesOrderId: "a", status: "PURCHASED" }],
    );
    expect(m.get("a")).toEqual({ heldVnd: 600000, lastItem: true });
  });
  it("đã hoàn hết thì không cảnh báo", () => {
    const m = heldMoneyByOrder(
      [
        { salesOrderId: "a", amountVnd: 500000, kind: "deposit" },
        { salesOrderId: "a", amountVnd: 500000, kind: "refund" },
      ],
      [],
    );
    expect(m.size).toBe(0);
  });
  it("mục cuối: không tính mục đã huỷ / trả / chuyển khách (khớp _refresh_order_status)", () => {
    const paid = [{ salesOrderId: "a", amountVnd: 1, kind: "deposit" }];
    const line = (status: string) => ({ salesOrderId: "a", status });
    expect(heldMoneyByOrder(paid, [line("PURCHASED"), line("CANCELLED"), line("RETURNED"), line("TRANSFERRED")]).get("a")?.lastItem).toBe(true);
    expect(heldMoneyByOrder(paid, [line("PURCHASED"), line("CONFIRMED")]).get("a")?.lastItem).toBe(false);
  });
});
