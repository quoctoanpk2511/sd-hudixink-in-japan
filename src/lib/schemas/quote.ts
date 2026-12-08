import { z } from "zod";
import { id, money, optionalText } from "./common";

export const quoteItemSchema = z.object({
  orderItemId: id("dòng hàng"),
  unitPriceVnd: money("Giá bán"),
});

export const quoteItemsSchema = z.object({
  items: z.array(quoteItemSchema).min(1, { error: "Chưa có dòng nào để báo giá" }).max(500),
});

export const respondQuoteSchema = z.object({
  itemIds: z.array(id("dòng hàng")).min(1, { error: "Chưa chọn dòng nào" }),
  accepted: z.boolean(),
  note: optionalText(1000),
});
