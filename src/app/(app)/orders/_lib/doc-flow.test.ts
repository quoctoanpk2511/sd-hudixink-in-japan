import { describe, expect, it } from "vitest";
import { flowState, summarizeFlow } from "./doc-flow";

const item = (status: string, price_status = "NOT_PRICED", batch: string | null = null) => ({
  status,
  price_status,
  batch_id: batch,
  batch_code: batch && `BT-${batch}`,
});

describe("luồng chứng từ", () => {
  it("đếm mục qua từng mốc, bỏ mục huỷ / chuyển khách, gộp chuyến hàng trùng", () => {
    const r = summarizeFlow([
      item("DELIVERED", "ACCEPTED", "a"),
      item("PURCHASED", "QUOTED", "a"),
      item("CONFIRMED"),
      item("CANCELLED", "ACCEPTED", "b"),
      item("TRANSFERRED", "REJECTED", "b"),
    ]);
    expect(r).toEqual({
      total: 3,
      bought: 2,
      quoted: 2,
      accepted: 1,
      shipped: 2,
      delivered: 1,
      batches: [{ id: "a", code: "BT-a" }],
    });
  });
  it("trạng thái mốc", () => {
    expect(flowState(0, 3)).toBe("none");
    expect(flowState(1, 3)).toBe("partial");
    expect(flowState(3, 3)).toBe("done");
    expect(flowState(0, 0)).toBe("none");
  });
});
