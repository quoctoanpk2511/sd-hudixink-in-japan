import type { StatusTone } from "@/lib/order-status";
import type { Permission } from "@/lib/permissions";

/** Ai được ghi hạn sử dụng (khớp RLS order_item_expiries). */
export const EXPIRY_PERMISSIONS: readonly Permission[] = ["order.update", "status.jp", "status.vn"];

/** Chỉ có ý nghĩa khi hàng đã mua về. */
const TRACKED = ["PURCHASED", "PACKED", "SHIPPED", "ARRIVED_VN", "DELIVERED", "COMPLETED", "RETURNED"];
export function canTrackExpiry(status: string): boolean {
  return TRACKED.includes(status);
}

export type Expiry = { date: string; daysLeft: number; warning: boolean };

/** Màu nhãn: quá hạn = đỏ, sắp hết hạn = vàng, còn lại = trung tính. Hàng đã giao không cảnh báo. */
export function expiryTone(e: Expiry): StatusTone {
  if (!e.warning) return "neutral";
  return e.daysLeft < 0 ? "shu" : "yamabuki";
}
