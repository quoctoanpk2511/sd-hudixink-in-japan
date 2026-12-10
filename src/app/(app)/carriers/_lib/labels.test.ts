import { describe, expect, it } from "vitest";
import { MESSAGES } from "@/i18n/messages";
import { createTranslator } from "@/i18n/translate";
import { buildTrackingUrl, formatMoneyIn, formatRatePerKg, isWeightBasis, WEIGHT_BASES } from "./labels";

describe("carrier labels", () => {
  it("mỗi cách tính cân đều có nhãn ở cả hai ngôn ngữ", () => {
    for (const lang of ["vi", "en"] as const) {
      const t = createTranslator(MESSAGES[lang]);
      for (const b of WEIGHT_BASES) expect(t(`enums.weightBasis.${b}`)).not.toBe(`enums.weightBasis.${b}`);
    }
    expect(isWeightBasis("max")).toBe(true);
    expect(isWeightBasis("other")).toBe(false);
  });
  it("định dạng theo tiền tệ", () => {
    expect(formatMoneyIn("VND", 130000)).toBe("130.000\u00a0₫");
    expect(formatMoneyIn("JPY", 1500)).toBe("¥1,500");
    expect(formatRatePerKg("JPY", 1500)).toBe("¥1,500/kg");
    expect(formatRatePerKg("VND", null)).toBe("—");
  });
  it("link tra vận đơn", () => {
    expect(buildTrackingUrl("https://t.example.com/?no={tracking_no}", "AB 12")).toBe("https://t.example.com/?no=AB%2012");
    expect(buildTrackingUrl(null, "x")).toBeNull();
  });
});
