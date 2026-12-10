import { isGoneStatus } from "@/lib/order-status";

/** Mốc của luồng chứng từ: chưa có gì / làm một phần / xong. */
export type FlowState = "none" | "partial" | "done";

export function flowState(done: number, total: number): FlowState {
  if (done <= 0 || total <= 0) return "none";
  return done >= total ? "done" : "partial";
}

type FlowItem = { status: string; price_status: string; batch_id: string | null; batch_code: string | null };

const BOUGHT = ["PURCHASED", "PACKED", "SHIPPED", "ARRIVED_VN", "DELIVERED", "COMPLETED", "RETURNED"];
const DELIVERED = ["DELIVERED", "COMPLETED"];

/** Đếm số mục đã qua từng mốc. Mục đã huỷ / đã chuyển khách không tính. */
export function summarizeFlow(items: FlowItem[]) {
  const live = items.filter((i) => !isGoneStatus(i.status));
  const batches = new Map<string, string>();
  for (const i of live) if (i.batch_id && i.batch_code) batches.set(i.batch_id, i.batch_code);
  return {
    total: live.length,
    bought: live.filter((i) => BOUGHT.includes(i.status)).length,
    quoted: live.filter((i) => i.price_status !== "NOT_PRICED").length,
    accepted: live.filter((i) => i.price_status === "ACCEPTED").length,
    shipped: live.filter((i) => i.batch_id).length,
    delivered: live.filter((i) => DELIVERED.includes(i.status)).length,
    batches: [...batches].map(([id, code]) => ({ id, code })),
  };
}
