import { ITEM_STATUSES, allowedNextStatuses, type ItemStatusCode } from "@/lib/order-status";

/** Các cột luôn hiện trên bảng Kanban, theo thứ tự luồng hàng. */
export const BOARD_STATUSES = [
  "WISHLIST",
  "CONFIRMED",
  "OUT_OF_STOCK",
  "PURCHASED",
  "PACKED",
  "SHIPPED",
  "ARRIVED_VN",
  "DELIVERED",
] as const satisfies readonly ItemStatusCode[];

/** Cột chỉ để thả (huỷ / trả hàng): hiện khi người dùng có quyền chuyển tới. */
const DROP_ONLY: readonly ItemStatusCode[] = ["RETURNED", "CANCELLED"];

export type BoardCard = {
  id: string;
  orderId: string;
  soNumber: string;
  lineNo: number;
  title: string;
  customer: string | null;
  qty: number;
  status: string;
  priceStatus: string;
  needsReview: boolean;
  batchCode: string | null;
};

export function boardColumns(permissions: readonly string[]): ItemStatusCode[] {
  const reachable = new Set(ITEM_STATUSES.flatMap((s) => allowedNextStatuses(s, permissions)));
  return [...BOARD_STATUSES, ...DROP_ONLY.filter((s) => reachable.has(s))];
}

/** Thả thẻ đang ở `from` vào cột `to` có hợp lệ không (đúng luồng + đủ quyền). */
export function canDrop(from: string, to: string, permissions: readonly string[]): boolean {
  return (allowedNextStatuses(from, permissions) as string[]).includes(to);
}
