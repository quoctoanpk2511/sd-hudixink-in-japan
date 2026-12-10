import { describe, expect, it } from "vitest";
import { canTrackExpiry, expiryTone } from "./expiry";

describe("hạn sử dụng", () => {
  it("màu cảnh báo", () => {
    expect(expiryTone({ date: "2026-12-31", daysLeft: 20, warning: false })).toBe("neutral");
    expect(expiryTone({ date: "2026-12-17", daysLeft: 0, warning: true })).toBe("yamabuki");
    expect(expiryTone({ date: "2026-12-09", daysLeft: -1, warning: true })).toBe("shu");
    expect(expiryTone({ date: "2026-12-09", daysLeft: -1, warning: false })).toBe("neutral");
  });
  it("chỉ ghi khi hàng đã mua", () => {
    expect(canTrackExpiry("CONFIRMED")).toBe(false);
    expect(canTrackExpiry("PURCHASED")).toBe(true);
  });
});
