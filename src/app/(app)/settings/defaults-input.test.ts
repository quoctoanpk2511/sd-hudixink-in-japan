import { MESSAGES } from "@/i18n/messages";
import { createTranslator } from "@/i18n/translate";
import { describe, expect, it } from "vitest";
import { defaultsSchema, formDataToObject, toSettingEntries } from "./defaults-input";
import { formatSettingValue, settingLabel } from "./settings-meta";

function form(over: Record<string, string> = {}) {
  const fd = new FormData();
  const base: Record<string, string> = {
    defaultMarkupPct: "20",
    priceRoundingVnd: "5.000",
    defaultPackingPerUnitVnd: "10000",
    defaultDepositPct: "30",
    defaultCarrierId: "",
    defaultWeightBasis: "actual",
    defaultVolumetricDivisor: "6000",
    defaultAllocationMethod: "by_weight",
    ...over,
  };
  for (const [k, v] of Object.entries(base)) fd.set(k, v);
  return fd;
}

describe("defaultsSchema + toSettingEntries", () => {
  it("map FormData sang cặp khoá / giá trị jsonb (số là number, chuỗi là string)", () => {
    const r = defaultsSchema.safeParse(formDataToObject(form({ priceRoundingVnd: "5000" })));
    expect(r.success).toBe(true);
    if (!r.success) return;
    const entries = Object.fromEntries(toSettingEntries(r.data).map((e) => [e.key, e.value]));
    expect(entries).toMatchObject({
      default_markup_pct: 20,
      price_rounding_vnd: 5000,
      default_packing_per_unit_vnd: 10000,
      default_deposit_pct: 30,
      default_carrier_id: "",
      default_weight_basis: "actual",
      default_volumetric_divisor: 6000,
      default_allocation_method: "by_weight",
    });
  });
  it("từ chối cọc > 100, cách tính cân sai, thiếu % lãi", () => {
    expect(defaultsSchema.safeParse(formDataToObject(form({ defaultDepositPct: "150" }))).success).toBe(false);
    expect(defaultsSchema.safeParse(formDataToObject(form({ defaultWeightBasis: "x" }))).success).toBe(false);
    expect(defaultsSchema.safeParse(formDataToObject(form({ defaultMarkupPct: "" }))).success).toBe(false);
  });
});

describe("formatSettingValue", () => {
  const t = createTranslator(MESSAGES.vi);
  const te = createTranslator(MESSAGES.en);
  it("nhãn khoá cài đặt theo ngôn ngữ", () => {
    expect(settingLabel("default_markup_pct", t)).toBe("% lợi nhuận cộng thêm mặc định");
    expect(settingLabel("default_markup_pct", te)).toBe("Default markup %");
    expect(settingLabel("unknown_key", t)).toBe("unknown_key");
  });
  it("hiển thị theo loại", () => {
    expect(formatSettingValue("fx_rate_jpy_vnd", 170, t)).toBe("1 ¥ = 170 ₫");
    expect(formatSettingValue("default_markup_pct", 20, t)).toBe("20%");
    expect(formatSettingValue("default_carrier_id", "x", t, new Map([["x", "EMS"]]))).toBe("EMS");
    expect(formatSettingValue("default_carrier_id", null, t)).toBe("—");
    expect(formatSettingValue("default_carrier_id", "", t)).toBe("Chưa chọn");
    expect(formatSettingValue("default_allocation_method", "by_qty", t)).toBe("Theo số lượng");
    expect(formatSettingValue("default_allocation_method", "by_qty", te)).toBe("By quantity");
  });
});
