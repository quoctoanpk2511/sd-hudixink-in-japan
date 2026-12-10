import { z } from "zod";
import { MAX_PASTE_CHARS } from "./paste-list";
import { ORDER_CHANNELS, checkbox, dateStr, id, optionalId, optionalPercent, optionalText } from "@/lib/schemas";

export const updateOrderHeaderSchema = z.object({
  orderId: id("đơn hàng"),
  addressId: optionalId,
  ownerId: optionalId,
  channel: z.enum(ORDER_CHANNELS, { error: "Kênh đặt hàng không hợp lệ" }),
  depositPct: optionalPercent("% cọc").refine((v) => v === null || v <= 100, { error: "% cọc tối đa 100" }),
  note: optionalText(),
});

export const updateItemSchema = z.object({
  itemId: id("dòng hàng"),
  variantId: optionalId,
  qty: z.preprocess(
    (v) => (typeof v === "string" ? Number(v.replace(",", ".")) : v),
    z.number({ error: "Số lượng không hợp lệ" }).positive({ error: "Số lượng phải lớn hơn 0" }).max(99999),
  ),
  note: optionalText(1000),
  needsReview: checkbox,
  reviewReason: optionalText(300),
  confirm: checkbox,
});

/** Hạn sử dụng: để trống = xoá. */
export const itemExpirySchema = z.object({
  itemId: id("dòng hàng"),
  expiryDate: z.union([z.literal(""), dateStr("Ngày").refine((s) => !Number.isNaN(Date.parse(s)), { error: "Ngày không hợp lệ" })]),
});

export const cancelOrderSchema = z.object({
  orderId: id("đơn hàng"),
  note: z
    .string({ error: "Vui lòng nhập lý do huỷ đơn" })
    .trim()
    .min(1, { error: "Vui lòng nhập lý do huỷ đơn" })
    .max(1000),
});

export const deleteOrderSchema = z.object({ orderId: id("đơn hàng") });
export const reopenPriceSchema = z.object({ itemId: id("dòng hàng"), orderId: id("đơn hàng") });

export const searchTextSchema = z.string().trim().min(2).max(100);

/** Văn bản dán từ tin nhắn để tách dòng. */
export const pasteInputSchema = z
  .string({ error: "Vui lòng dán danh sách hàng" })
  .trim()
  .min(1, { error: "Vui lòng dán danh sách hàng" })
  .max(MAX_PASTE_CHARS, { error: "Danh sách quá dài, hãy chia nhỏ" });
