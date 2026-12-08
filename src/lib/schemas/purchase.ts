import { z } from "zod";
import { dateStr, id, money, optionalText, quantity } from "./common";

export const purchaseItemSchema = z.object({
  orderItemId: id("dòng hàng"),
  qty: quantity,
  unitCostJpy: money("Giá vốn (JPY)"),
});

export const createPurchaseSchema = z.object({
  vendorId: id("người bán"),
  purchaseDate: dateStr("Ngày mua"),
  note: optionalText(),
  items: z.array(purchaseItemSchema).min(1, { error: "Phiếu mua cần ít nhất một dòng" }).max(200),
});
export type CreatePurchaseInput = z.infer<typeof createPurchaseSchema>;

export const cancelPurchaseSchema = z.object({
  purchaseId: id("phiếu mua"),
  reason: z.string({ error: "Vui lòng nhập lý do" }).trim().min(1, { error: "Vui lòng nhập lý do" }),
});
