import { z } from "zod";
import { dateStr, id, money, optionalId, optionalText, quantity } from "./common";

export const purchaseItemSchema = z.object({
  orderItemId: id("dòng hàng"),
  qty: quantity,
  /** Giá mua theo tiền tệ của phiếu (VND hoặc JPY tuỳ cài đặt). Tên cột giữ `_jpy` ở DB. */
  unitCostJpy: money("Giá mua"),
});

export const createPurchaseSchema = z.object({
  vendorId: optionalId,
  purchaseDate: dateStr("Ngày mua"),
  note: optionalText(),
  items: z.array(purchaseItemSchema).min(1, { error: "Phiếu mua cần ít nhất một dòng" }).max(200),
});
export type CreatePurchaseInput = z.infer<typeof createPurchaseSchema>;

/** Ghi nhanh giá mua cho một dòng đơn (không cần mở phiếu mua). Cửa hàng và ngày mua là tuỳ chọn. */
export const recordItemCostSchema = z.object({
  orderItemId: id("dòng hàng"),
  unitCost: money("Giá mua"),
  vendorId: optionalId,
  purchaseDate: z.preprocess(
    (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
    dateStr("Ngày mua").optional(),
  ),
});
export type RecordItemCostInput = z.infer<typeof recordItemCostSchema>;

export const cancelPurchaseSchema = z.object({
  purchaseId: id("phiếu mua"),
  reason: z.string({ error: "Vui lòng nhập lý do" }).trim().min(1, { error: "Vui lòng nhập lý do" }),
});
