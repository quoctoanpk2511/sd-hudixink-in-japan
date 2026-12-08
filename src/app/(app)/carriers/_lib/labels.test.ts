import { describe, expect, it } from "vitest";
import { buildTrackingUrl, formatMoneyIn, formatRatePerKg, WEIGHT_BASIS_LABEL } from "./labels";

describe("carrier labels", () => {
  it("nhãn cách tính cân", () => {
    expect(WEIGHT_BASIS_LABEL.actual).toBe("Cân thật");
    expect(WEIGHT_BASIS_LABEL.volumetric).toBe("Cân quy đổi");
    expect(WEIGHT_BASIS_LABEL.max).toBe("Lấy số lớn hơn");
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
