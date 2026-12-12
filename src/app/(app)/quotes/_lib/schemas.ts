import { z } from "zod";
import { ORDER_CHANNELS, dateStr, id, optionalId, optionalMoney, optionalPercent, optionalText, quantity, requiredText } from "@/lib/schemas";

/** Một mục báo giá. Giá bán và giá vốn dự kiến được để trống (bổ sung trước khi gửi khách). */
export const quotationItemSchema = z.object({
  requestedText: requiredText("lời khách đặt", 500),
  variantId: optionalId,
  qty: quantity,
  estUnitCostJpy: optionalMoney("Giá vốn (JPY)"),
  unitPriceVnd: optionalMoney("Giá bán"),
  note: optionalText(1000),
});

const optionalDate = (label: string) =>
  z.preprocess((v) => (v == null || (typeof v === "string" && v.trim() === "") ? null : v), dateStr(label).nullable());

export const quotationSchema = z
  .object({
    quotationId: optionalId,
    customerId: id("khách hàng"),
    ownerId: optionalId,
    quoteDate: dateStr("Ngày"),
    validUntil: optionalDate("Ngày"),
    channel: z.enum(ORDER_CHANNELS, { error: "Kênh đặt hàng không hợp lệ" }).default("zalo"),
    depositPct: optionalPercent("% cọc").refine((v) => v === null || v <= 100, { error: "% cọc tối đa 100" }),
    note: optionalText(),
    items: z.array(quotationItemSchema).min(1, { error: "Cần ít nhất một dòng hàng" }).max(200),
  })
  .refine((v) => v.validUntil === null || v.validUntil >= v.quoteDate, {
    path: ["validUntil"],
    error: "Ngày hết hiệu lực phải từ ngày báo giá trở đi",
  });

export const quotationStatusSchema = z.object({
  quotationId: id("báo giá"),
  status: z.enum(["DRAFT", "SENT", "REJECTED", "CANCELLED"], { error: "Trạng thái không hợp lệ" }),
  note: optionalText(1000),
});

export const convertQuotationSchema = z.object({
  quotationId: id("báo giá"),
  itemIds: z.array(id("dòng hàng")).min(1, { error: "Chọn ít nhất một mục khách đồng ý mua" }),
  note: optionalText(1000),
});

export const priceHintSchema = z.object({
  customerId: id("khách hàng"),
  variantId: id("sản phẩm"),
  costJpy: optionalMoney("Giá vốn (JPY)"),
});
