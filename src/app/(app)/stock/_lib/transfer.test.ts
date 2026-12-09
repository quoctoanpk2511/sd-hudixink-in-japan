import { describe, expect, it } from "vitest";
import { toTransferRpcArgs, transferFormToInput, transferPermissions, transferStockSchema } from "./transfer";

const ITEM = "11111111-1111-4111-8111-111111111111";
const CUST = "22222222-2222-4222-8222-222222222222";
const SRC = "33333333-3333-4333-8333-333333333333";
const ORDER = "44444444-4444-4444-8444-444444444444";

function form(over: Record<string, string> = {}) {
  const fd = new FormData();
  const base = { itemId: ITEM, qty: "1", maxQty: "3", customerId: CUST, sourceCustomerId: SRC, targetOrderId: "", note: "" };
  for (const [k, v] of Object.entries({ ...base, ...over })) fd.set(k, v);
  return transferStockSchema.safeParse(transferFormToInput(fd));
}

describe("transferStockSchema", () => {
  it("hợp lệ: tạo đơn mới khi không chọn đơn", () => {
    const r = form();
    expect(r.success).toBe(true);
    if (!r.success) return;
    expect(r.data.targetOrderId).toBeNull();
    expect(toTransferRpcArgs(r.data)).toEqual({
      p_item_id: ITEM,
      p_qty: 1,
      p_target_order_id: undefined,
      p_new_order_customer_id: CUST,
      p_note: undefined,
    });
    expect(transferPermissions(r.data)).toEqual(["order.update", "order.create"]);
  });

  it("chọn đơn có sẵn thì không gửi khách tạo đơn mới", () => {
    const r = form({ targetOrderId: ORDER, note: " khách quen " });
    expect(r.success).toBe(true);
    if (!r.success) return;
    expect(toTransferRpcArgs(r.data)).toMatchObject({
      p_target_order_id: ORDER,
      p_new_order_customer_id: undefined,
      p_note: "khách quen",
    });
    expect(transferPermissions(r.data)).toEqual(["order.update"]);
  });

  it("chuyển một phần hoặc cả dòng", () => {
    expect(form({ qty: "3" }).success).toBe(true);
    expect(form({ qty: "2" }).success).toBe(true);
  });

  it("số lượng vượt tồn, bằng 0, lẻ", () => {
    expect(form({ qty: "4" }).success).toBe(false);
    expect(form({ qty: "0" }).success).toBe(false);
    expect(form({ qty: "1.5" }).success).toBe(false);
  });

  it("không chuyển lại cho chính khách đã từ chối", () => {
    const r = form({ customerId: SRC });
    expect(r.success).toBe(false);
    if (r.success) return;
    expect(r.error.issues[0]?.path).toEqual(["customerId"]);
  });

  it("thiếu khách nhận", () => {
    expect(form({ customerId: "" }).success).toBe(false);
  });
});
