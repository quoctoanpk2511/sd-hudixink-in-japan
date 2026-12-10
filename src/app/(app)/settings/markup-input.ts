import { z } from "zod";
import { optionalPercent } from "@/lib/schemas";

// "12,5" -> "12.5"; DB chặn % lãi trên 500 (validate_app_setting).
const comma = (v: unknown) => (typeof v === "string" ? v.replace(",", ".") : v);
const pct = z.preprocess(
  comma,
  optionalPercent("% lãi").refine((v) => v == null || v <= 500, { error: "% lãi quá lớn" }),
);

export const markupSchema = z.object({
  defaultMarkupPct: pct.refine((v) => v !== null, { error: "Vui lòng nhập % lãi" }),
  retail: pct,
  wholesale: pct,
  family: pct,
});

/** Giá trị ghi vào app_settings; nhóm để trống = "" (dùng % sản phẩm / mặc định). */
export function toMarkupEntries(v: z.infer<typeof markupSchema>): { key: string; value: number | string }[] {
  return [
    { key: "default_markup_pct", value: v.defaultMarkupPct ?? 0 },
    { key: "markup_pct_retail", value: v.retail ?? "" },
    { key: "markup_pct_wholesale", value: v.wholesale ?? "" },
    { key: "markup_pct_family", value: v.family ?? "" },
  ];
}
