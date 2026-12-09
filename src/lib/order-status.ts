import type { Permission } from "@/lib/permissions";

export const ITEM_STATUSES = [
  "WISHLIST",
  "CONFIRMED",
  "PURCHASED",
  "OUT_OF_STOCK",
  "PACKED",
  "SHIPPED",
  "ARRIVED_VN",
  "DELIVERED",
  "COMPLETED",
  "CANCELLED",
  "RETURNED",
  "TRANSFERRED",
] as const;
export type ItemStatusCode = (typeof ITEM_STATUSES)[number];

export const PRICE_STATUSES = ["NOT_PRICED", "QUOTED", "ACCEPTED", "REJECTED"] as const;
export type PriceStatusCode = (typeof PRICE_STATUSES)[number];

export const ITEM_STATUS_LABEL: Record<ItemStatusCode, string> = {
  WISHLIST: "Wishlist",
  CONFIRMED: "Đã chốt",
  PURCHASED: "Đã mua",
  OUT_OF_STOCK: "Hết hàng",
  PACKED: "Đã đóng gói",
  SHIPPED: "Đã chuyển",
  ARRIVED_VN: "Đã về VN",
  DELIVERED: "Đã giao",
  COMPLETED: "Hoàn tất",
  CANCELLED: "Đã huỷ",
  RETURNED: "Trả hàng",
  TRANSFERRED: "Đã chuyển khách",
};

export const PRICE_STATUS_LABEL: Record<PriceStatusCode, string> = {
  NOT_PRICED: "Chưa báo giá",
  QUOTED: "Đã báo giá",
  ACCEPTED: "Khách đồng ý",
  REJECTED: "Khách từ chối",
};

export type StatusTone = "neutral" | "ai" | "shu" | "matcha" | "yamabuki";

export const ITEM_STATUS_TONE: Record<ItemStatusCode, StatusTone> = {
  WISHLIST: "neutral",
  CONFIRMED: "ai",
  PURCHASED: "ai",
  OUT_OF_STOCK: "yamabuki",
  PACKED: "ai",
  SHIPPED: "ai",
  ARRIVED_VN: "ai",
  DELIVERED: "matcha",
  COMPLETED: "matcha",
  CANCELLED: "neutral",
  RETURNED: "shu",
  TRANSFERRED: "neutral",
};

/** Khớp guard_order_item (SQL), supabase/migrations/20261209000100_phase1_workflows.sql §1.2. */
export const ITEM_TRANSITIONS: Record<ItemStatusCode, readonly ItemStatusCode[]> = {
  WISHLIST: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["WISHLIST", "PURCHASED", "OUT_OF_STOCK", "CANCELLED"],
  OUT_OF_STOCK: ["CONFIRMED", "CANCELLED"],
  PURCHASED: ["PACKED", "OUT_OF_STOCK", "CANCELLED"],
  PACKED: ["PURCHASED", "SHIPPED", "CANCELLED"],
  SHIPPED: ["ARRIVED_VN"],
  ARRIVED_VN: ["DELIVERED"],
  DELIVERED: ["COMPLETED", "RETURNED"],
  COMPLETED: [],
  CANCELLED: [],
  RETURNED: [],
  // Chỉ RPC transfer_stock_item đặt được; không chọn tay.
  TRANSFERRED: [],
};

/**
 * Quyền cần có để chuyển TỚI trạng thái đích (PLAN §3.2.1).
 * COMPLETED do hệ thống tự đặt (refresh_order_status) nên không có quyền thủ công.
 */
export const STATUS_PERMISSION: Partial<Record<ItemStatusCode, Permission>> = {
  WISHLIST: "order.update",
  CONFIRMED: "order.update",
  PURCHASED: "status.jp",
  OUT_OF_STOCK: "status.jp",
  PACKED: "status.jp",
  SHIPPED: "status.jp",
  ARRIVED_VN: "status.vn",
  DELIVERED: "status.vn",
  CANCELLED: "order.cancel",
  RETURNED: "order.cancel",
};

/**
 * Dòng không còn thuộc khách của đơn: đã huỷ hoặc đã chuyển sang khách khác.
 * Bỏ khỏi doanh thu, công nợ, báo cáo đợt, phân bổ cước (khớp các view SQL).
 */
export const GONE_ITEM_STATUSES: readonly ItemStatusCode[] = ["CANCELLED", "TRANSFERRED"];

export function isGoneStatus(status: string): boolean {
  return (GONE_ITEM_STATUSES as readonly string[]).includes(status);
}

/** Trạng thái hàng của "hàng tồn": đã mua về tay shop nhưng khách từ chối giá. */
export const STOCK_ITEM_STATUSES: readonly ItemStatusCode[] = ["PURCHASED", "PACKED", "SHIPPED", "ARRIVED_VN"];

/** Hàng tồn = khách từ chối báo giá và hàng đã mua (PLAN §3.2.2, §3.8). Khớp transfer_stock_item. */
export function isStockItem(item: { status: string; price_status: string }): boolean {
  return item.price_status === "REJECTED" && (STOCK_ITEM_STATUSES as readonly string[]).includes(item.status);
}

export function isItemStatus(s: string): s is ItemStatusCode {
  return (ITEM_STATUSES as readonly string[]).includes(s);
}

/** Các trạng thái đích người dùng được phép chọn thủ công từ `status`. */
export function allowedNextStatuses(
  status: string,
  permissions: readonly string[],
): ItemStatusCode[] {
  if (!isItemStatus(status)) return [];
  return ITEM_TRANSITIONS[status].filter((to) => {
    const need = STATUS_PERMISSION[to];
    return need !== undefined && permissions.includes(need);
  });
}
