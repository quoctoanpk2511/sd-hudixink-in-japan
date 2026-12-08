import { z } from "zod";
import { checkbox, id, optionalId, optionalMoney, optionalPercent, optionalText, requiredText } from "./common";

export const SHIPPING_RESTRICTIONS = ["liquid", "aerosol", "battery", "medicine"] as const;
export const CATEGORY_CODES = ["cosmetics", "supplements", "otc", "food", "other"] as const;

export const productSchema = z.object({
  nameVi: requiredText("tên sản phẩm"),
  nameOrigin: optionalText(500),
  brandId: optionalId,
  brandName: optionalText(200),
  categoryId: optionalId,
  uom: z.preprocess((v) => (typeof v === "string" && v.trim() ? v.trim() : "cái"), z.string().max(30)),
  markupPct: optionalPercent("% lãi"),
  shippingRestrictions: z.array(z.enum(SHIPPING_RESTRICTIONS)).default([]),
  sourceUrl: optionalText(1000),
  note: optionalText(),
  isActive: checkbox.default(true),
});
export type ProductInput = z.infer<typeof productSchema>;

export const variantSchema = z.object({
  productId: id("sản phẩm"),
  label: requiredText("tên biến thể", 100),
  janCode: optionalText(20),
  weightG: z.preprocess(
    (v) => (v === "" || v == null ? null : Number(v)),
    z.number({ error: "Cân nặng không hợp lệ" }).int({ error: "Cân nặng phải là số nguyên (gram)" }).positive({ error: "Cân nặng phải lớn hơn 0" }).nullable(),
  ),
  refCostJpy: optionalMoney("Giá vốn tham khảo"),
  isActive: checkbox.default(true),
});
export type VariantInput = z.infer<typeof variantSchema>;

export const aliasSchema = z.object({
  productId: id("sản phẩm"),
  alias: requiredText("bí danh", 200),
});

export const searchVariantsSchema = z.object({
  query: z.string().trim().min(1),
  limit: z.number().int().min(1).max(50).default(10),
});
