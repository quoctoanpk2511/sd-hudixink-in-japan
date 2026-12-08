import { describe, expect, it } from "vitest";
import {
  batchStatusLabel,
  formatKg,
  isBatchLocked,
  NEXT_BATCH_STATUS,
  parcelNeedsDimensions,
  parcelVolumeKg,
  validateParcelForBasis,
} from "./meta";

describe("batch meta", () => {
  it("chỉ cân quy đổi / lớn hơn cần kích thước thùng", () => {
    expect(parcelNeedsDimensions("actual")).toBe(false);
    expect(parcelNeedsDimensions("volumetric")).toBe(true);
    expect(parcelNeedsDimensions("max")).toBe(true);
  });

  it("validateParcelForBasis", () => {
    const noDims = { weightKg: 5, lengthCm: null, widthCm: null, heightCm: null };
    expect(validateParcelForBasis(noDims, "actual")).toBeNull();
    expect(validateParcelForBasis(noDims, "volumetric")).toMatch(/dài, rộng, cao/);
    expect(validateParcelForBasis({ ...noDims, lengthCm: 40, widthCm: 30 }, "max")).not.toBeNull();
    expect(validateParcelForBasis({ ...noDims, lengthCm: 40, widthCm: 30, heightCm: 20 }, "max")).toBeNull();
  });

  it("parcelVolumeKg = dài x rộng x cao / divisor", () => {
    expect(parcelVolumeKg({ lengthCm: 60, widthCm: 50, heightCm: 40 }, 6000)).toBe(20);
    expect(parcelVolumeKg({ lengthCm: null, widthCm: 50, heightCm: 40 }, 6000)).toBe(0);
    expect(parcelVolumeKg({ lengthCm: 60, widthCm: 50, heightCm: 40 }, 0)).toBe(0);
  });

  it("trạng thái đợt", () => {
    expect(batchStatusLabel("COLLECTING")).toBe("Đang gom");
    expect(batchStatusLabel("CLOSED")).toBe("Đã đóng sổ");
    expect(batchStatusLabel("???")).toBe("???");
    expect(isBatchLocked("CLOSED")).toBe(true);
    expect(isBatchLocked("ARRIVED")).toBe(false);
    expect(NEXT_BATCH_STATUS.COLLECTING?.to).toBe("SHIPPED");
    expect(NEXT_BATCH_STATUS.SHIPPED?.to).toBe("ARRIVED");
    expect(NEXT_BATCH_STATUS.ARRIVED).toBeUndefined();
  });

  it("formatKg", () => {
    expect(formatKg(12.5)).toBe("12,5 kg");
    expect(formatKg(3)).toBe("3 kg");
    expect(formatKg(null)).toBe("—");
  });
});
