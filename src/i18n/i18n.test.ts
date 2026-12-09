import { describe, expect, it } from "vitest";
import { DEFAULT_LOCALE, isLocale, toLocale } from "./config";
import { MESSAGES } from "./messages";
import { en } from "./messages/en";
import { vi } from "./messages/vi";
import { createTranslator, interpolate, leafKeys, lookup } from "./translate";
import { ITEM_STATUSES, PRICE_STATUSES } from "@/lib/order-status";

describe("từ điển", () => {
  it("EN có đúng các khoá của VI", () => {
    expect(leafKeys(en).sort()).toEqual(leafKeys(vi).sort());
  });
  it("không có chuỗi rỗng", () => {
    for (const locale of ["vi", "en"] as const) {
      for (const k of leafKeys(MESSAGES[locale])) expect(lookup(MESSAGES[locale], k)?.trim(), `${locale}:${k}`).toBeTruthy();
    }
  });
  it("biến {x} giống nhau giữa hai bản", () => {
    const vars = (s: string | undefined) => [...(s ?? "").matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    for (const k of leafKeys(vi)) expect(vars(lookup(en, k)), k).toEqual(vars(lookup(vi, k)));
  });
  it("phủ mọi trạng thái mục và trạng thái giá", () => {
    for (const s of ITEM_STATUSES) expect(vi.itemStatus[s]).toBeTruthy();
    for (const s of PRICE_STATUSES) expect(vi.priceStatus[s]).toBeTruthy();
  });
});

describe("translate", () => {
  it("tra khoá lồng nhau", () => {
    expect(createTranslator(MESSAGES.en)("nav.orders")).toBe("Sales Orders");
    expect(createTranslator(MESSAGES.vi)("itemStatus.CONFIRMED")).toBe("Đã xác nhận đặt");
  });
  it("chèn biến, giữ nguyên biến thiếu", () => {
    expect(interpolate("{n} mục, {x}", { n: 3 })).toBe("3 mục, {x}");
    expect(interpolate("không biến")).toBe("không biến");
  });
  it("khoá không tồn tại trả về chính khoá; dùng bản dự phòng nếu có", () => {
    const t = createTranslator({ a: { b: "x" } } as { a: { b: string; c?: string } });
    expect(lookup({ a: "x" }, "a.b")).toBeUndefined();
    expect(t("a.b")).toBe("x");
  });
});

describe("config", () => {
  it("locale hợp lệ / mặc định", () => {
    expect(isLocale("en")).toBe(true);
    expect(isLocale("jp")).toBe(false);
    expect(toLocale(undefined)).toBe(DEFAULT_LOCALE);
    expect(toLocale("en")).toBe("en");
  });
});
