import { isGoneStatus } from "@/lib/order-status";

/** Tiền khách đã trả còn nằm trên đơn cũ khi chuyển hàng tồn (PLAN §3.8). */
export type OrderMoney = {
  /** Tổng phiếu thu còn hiệu lực đã phân bổ cho đơn (trừ hoàn tiền). */
  heldVnd: number;
  /** Đơn chỉ còn đúng một mục còn hiệu lực: chuyển hết mục này thì đơn tự huỷ (_refresh_order_status). */
  lastItem: boolean;
};

export type AllocationRow = { salesOrderId: string; amountVnd: number; kind: string };
export type OrderLineRow = { salesOrderId: string; status: string };

/** Tính tiền đang giữ + "mục cuối" theo từng đơn. Đơn không giữ tiền thì không có trong kết quả. */
export function heldMoneyByOrder(allocations: readonly AllocationRow[], lines: readonly OrderLineRow[]): Map<string, OrderMoney> {
  const held = new Map<string, number>();
  for (const a of allocations) {
    held.set(a.salesOrderId, (held.get(a.salesOrderId) ?? 0) + (a.kind === "refund" ? -a.amountVnd : a.amountVnd));
  }
  const active = new Map<string, number>();
  for (const l of lines) {
    if (isGoneStatus(l.status) || l.status === "RETURNED") continue;
    active.set(l.salesOrderId, (active.get(l.salesOrderId) ?? 0) + 1);
  }
  const out = new Map<string, OrderMoney>();
  for (const [id, heldVnd] of held) {
    if (heldVnd > 0) out.set(id, { heldVnd, lastItem: (active.get(id) ?? 0) <= 1 });
  }
  return out;
}
