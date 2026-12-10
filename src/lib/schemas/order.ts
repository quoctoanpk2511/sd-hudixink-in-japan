import { z } from "zod";
import { dateStr, id, optionalId, optionalPercent, optionalText, quantity, requiredText } from "./common";
import { ITEM_STATUSES } from "../order-status";

export const ORDER_CHANNELS = ["zalo", "facebook", "direct", "other"] as const;

export const orderItemInputSchema = z.object({
  requestedText: requiredText("lời khách đặt", 500),
  variantId: optionalId,
  qty: quantity,
  note: optionalText(1000),
});
export type OrderItemInput = z.infer<typeof orderItemInputSchema>;

export const createOrderSchema = z.object({
  customerId: id("khách hàng"),
  addressId: optionalId,
  ownerId: optionalId,
  orderDate: dateStr("Ngày đặt"),
  channel: z.enum(ORDER_CHANNELS, { error: "Kênh đặt hàng không hợp lệ" }).default("zalo"),
  depositPct: optionalPercent("% cọc"),
  note: optionalText(),
  items: z.array(orderItemInputSchema).min(1, { error: "Đơn cần ít nhất một dòng hàng" }).max(200),
});
export type CreateOrderInput = z.infer<typeof createOrderSchema>;

export const addOrderItemsSchema = z.object({
  orderId: id("đơn hàng"),
  items: z.array(orderItemInputSchema).min(1, { error: "Cần ít nhất một dòng hàng" }).max(200),
});

export const setItemsStatusSchema = z
  .object({
    itemIds: z.array(id("dòng hàng")).min(1, { error: "Chưa chọn dòng nào" }),
    status: z.enum(ITEM_STATUSES, { error: "Trạng thái không hợp lệ" }),
    note: optionalText(1000),
  })
  .refine((v) => !["CANCELLED", "RETURNED"].includes(v.status) || v.note !== null, {
    path: ["note"],
    error: "Vui lòng nhập lý do huỷ / trả hàng",
  });

export const assignBatchSchema = z.object({
  itemIds: z.array(id("dòng hàng")).min(1, { error: "Chưa chọn dòng nào" }),
  batchId: optionalId,
});
