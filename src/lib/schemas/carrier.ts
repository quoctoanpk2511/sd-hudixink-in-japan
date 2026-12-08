import { z } from "zod";
import { checkbox, optionalMoney, optionalPositive, optionalText, requiredText } from "./common";

export const carrierSchema = z.object({
  name: requiredText("tên đơn vị vận chuyển", 200),
  contact: optionalText(500),
  ratePerKg: optionalPositive("Đơn giá cước"),
  rateCurrency: z.enum(["VND", "JPY"], { error: "Tiền tệ không hợp lệ" }).default("VND"),
  weightBasis: z.enum(["actual", "volumetric", "max"], { error: "Cách tính cân không hợp lệ" }).default("actual"),
  volumetricDivisor: z.preprocess(
    (v) => (v === "" || v == null ? 6000 : Number(v)),
    z.number({ error: "Hệ số quy đổi không hợp lệ" }).int().positive({ error: "Hệ số quy đổi phải lớn hơn 0" }),
  ),
  minFee: optionalMoney("Phí tối thiểu"),
  leadTimeDays: z.preprocess(
    (v) => (v === "" || v == null ? null : Number(v)),
    z.number({ error: "Số ngày không hợp lệ" }).int().min(0).nullable(),
  ),
  trackingUrlTpl: optionalText(1000),
  note: optionalText(),
  isActive: checkbox.default(true),
});
export type CarrierInput = z.infer<typeof carrierSchema>;
