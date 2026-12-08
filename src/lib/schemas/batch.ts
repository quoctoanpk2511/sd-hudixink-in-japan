import { z } from "zod";
import { id, money, optionalId, optionalText, requiredText } from "./common";

export const createBatchSchema = z.object({
  name: requiredText("tên đợt", 200),
  carrierId: optionalId,
  note: optionalText(),
});

export const updateBatchSchema = z.object({
  batchId: id("đợt"),
  carrierId: optionalId,
  trackingNo: optionalText(100),
  shippedAt: optionalText(40),
  arrivedAt: optionalText(40),
  shippingActualVnd: z.preprocess(
    (v) => (v === "" || v == null ? null : v),
    money("Cước thực tế").nullable(),
  ),
  note: optionalText(),
});

export const COST_KINDS = ["shipping", "packing", "customs", "other"] as const;

export const batchCostSchema = z.object({
  batchId: id("đợt"),
  kind: z.enum(COST_KINDS, { error: "Loại chi phí không hợp lệ" }),
  amountVnd: money("Số tiền"),
  note: optionalText(500),
});

export const parcelSchema = z.object({
  batchId: id("đợt"),
  weightKg: z.preprocess(
    (v) => (typeof v === "string" ? Number(v) : v),
    z.number({ error: "Cân nặng không hợp lệ" }).positive({ error: "Cân nặng phải lớn hơn 0" }),
  ),
  lengthCm: z.preprocess((v) => (v === "" || v == null ? null : Number(v)), z.number().positive().nullable()),
  widthCm: z.preprocess((v) => (v === "" || v == null ? null : Number(v)), z.number().positive().nullable()),
  heightCm: z.preprocess((v) => (v === "" || v == null ? null : Number(v)), z.number().positive().nullable()),
});

export const setActualCostsSchema = z.object({
  orderItemId: id("dòng hàng"),
  unitShippingVnd: money("Cước/đv"),
  unitPackingVnd: money("Đóng gói/đv"),
});

export const batchIdSchema = z.object({ batchId: id("đợt") });
