import { z } from "zod";
import { batchCostSchema, parcelSchema } from "@/lib/schemas/batch";
import { dateStr, id, optionalId, optionalMoney, optionalPositive, optionalText, requiredText } from "@/lib/schemas/common";
import { ALLOCATION_METHODS, BATCH_COST_KINDS, RATE_CURRENCIES, TRANSPORT_MODES, WEIGHT_BASES } from "./meta";

const optionalDate = (label: string) =>
  z.preprocess(
    (v) => (v == null || (typeof v === "string" && v.trim() === "") ? null : v),
    dateStr(label).nullable(),
  );

const transportMode = z.enum(TRANSPORT_MODES, { error: "Hình thức vận chuyển không hợp lệ" }).default("CARRIER");

/** Thông tin đợt (bảng batches). Mở rộng cục bộ vì schema dùng chung chưa có đủ trường. */
export const batchSettingsSchema = z.object({
  batchId: id("đợt"),
  name: optionalText(200),
  transportMode,
  carrierId: optionalId,
  trackingNo: optionalText(100),
  courierName: optionalText(200),
  courierPhone: optionalText(50),
  flightNo: optionalText(50),
  shipDate: optionalDate("Ngày gửi"),
  eta: optionalDate("Ngày dự kiến về"),
  arrivedDate: optionalDate("Ngày về"),
  weightBasis: z.enum(WEIGHT_BASES, { error: "Cách tính cân không hợp lệ" }),
  volumetricDivisor: z.preprocess(
    (v) => (v === "" || v == null ? undefined : Number(v)),
    z
      .number({ error: "Hệ số quy đổi không hợp lệ" })
      .int({ error: "Hệ số quy đổi phải là số nguyên" })
      .positive({ error: "Hệ số quy đổi phải lớn hơn 0" }),
  ),
  ratePerKg: optionalPositive("Đơn giá cước"),
  rateCurrency: z.enum(RATE_CURRENCIES, { error: "Tiền tệ không hợp lệ" }),
  minFee: optionalMoney("Phí tối thiểu"),
  allocationMethod: z.enum(ALLOCATION_METHODS, { error: "Cách phân bổ không hợp lệ" }),
  shippingActualVnd: optionalMoney("Cước thực tế"),
  note: optionalText(),
});

export const createBatchFormSchema = z.object({
  name: requiredText("tên đợt", 200),
  transportMode,
  carrierId: optionalId,
  courierName: optionalText(200),
  note: optionalText(),
});

/** Chi phí đợt: chỉ các loại có trong bảng batch_costs (không có "shipping"). */
export const batchCostFormSchema = batchCostSchema.extend({
  kind: z.enum(BATCH_COST_KINDS, { error: "Loại chi phí không hợp lệ" }),
});

export const parcelFormSchema = parcelSchema.extend({ parcelId: optionalId });

export const itemIdsSchema = z.object({
  batchId: id("đợt"),
  ids: z.array(id("dòng hàng")).min(1, { error: "Chưa chọn dòng nào" }).max(500),
});

export const BULK_STATUSES = ["PACKED", "SHIPPED", "ARRIVED_VN", "DELIVERED"] as const;
export const bulkStatusSchema = z.object({ status: z.enum(BULK_STATUSES, { error: "Trạng thái không hợp lệ" }) });
