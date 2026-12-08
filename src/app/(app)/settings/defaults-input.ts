import { z } from "zod";
import { appSettingsSchema, optionalPercent } from "@/lib/schemas";

const toNum = (v: unknown) => (typeof v === "string" ? (v.trim() === "" ? undefined : Number(v.trim().replace(",", "."))) : v);

/** appSettingsSchema + hai khoá còn thiếu (cách tính cân, hệ số thể tích); cọc tối đa 100%. */
export const defaultsSchema = appSettingsSchema.extend({
  defaultDepositPct: optionalPercent("% cọc mặc định").refine((v) => v == null || v <= 100, {
    error: "% cọc tối đa 100",
  }),
  defaultWeightBasis: z.enum(["actual", "volumetric", "max"], { error: "Cách tính cân không hợp lệ" }),
  defaultVolumetricDivisor: z.preprocess(
    toNum,
    z.number({ error: "Hệ số thể tích không hợp lệ" }).int({ error: "Hệ số phải là số nguyên" }).positive({ error: "Hệ số phải lớn hơn 0" }),
  ),
});
export type DefaultsInput = z.infer<typeof defaultsSchema>;

/** FormData -> object phẳng (giá trị cuối cùng thắng). */
export function formDataToObject(fd: FormData): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of fd.entries()) {
    if (typeof v === "string") out[k] = v;
  }
  return out;
}

export type SettingEntry = { key: string; value: number | string };

/** Input đã validate -> danh sách (key, giá trị jsonb) để ghi vào app_settings. */
export function toSettingEntries(input: DefaultsInput): SettingEntry[] {
  return [
    { key: "default_markup_pct", value: input.defaultMarkupPct ?? 0 },
    { key: "price_rounding_vnd", value: input.priceRoundingVnd },
    { key: "default_packing_per_unit_vnd", value: input.defaultPackingPerUnitVnd },
    { key: "default_deposit_pct", value: input.defaultDepositPct ?? 0 },
    // Json null không ghi được qua PostgREST (thành SQL NULL); "" được DB đọc như chưa chọn (nullif).
    { key: "default_carrier_id", value: input.defaultCarrierId ?? "" },
    { key: "default_weight_basis", value: input.defaultWeightBasis },
    { key: "default_volumetric_divisor", value: input.defaultVolumetricDivisor },
    { key: "default_allocation_method", value: input.defaultAllocationMethod },
    { key: "quote_reminder_days", value: input.quoteReminderDays },
  ];
}
