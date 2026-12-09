import { describe, expect, it } from "vitest";
import { isInternalNavigation, isPageChange, normalizePath, skeletonKindFor } from "./route-skeleton";

describe("skeletonKindFor", () => {
  it("chọn kiểu theo đường dẫn", () => {
    expect(skeletonKindFor("/")).toBe("dashboard");
    expect(skeletonKindFor("/orders")).toBe("list");
    expect(skeletonKindFor("/orders?page=2")).toBe("list");
    expect(skeletonKindFor("/orders/abc")).toBe("detail");
    expect(skeletonKindFor("/receivables/abc")).toBe("detail");
    expect(skeletonKindFor("/orders/new")).toBe("form");
    expect(skeletonKindFor("/settings")).toBe("form");
    expect(skeletonKindFor("/reports")).toBe("report");
    expect(skeletonKindFor("/purchases/shopping")).toBe("list");
  });
});

describe("isPageChange / normalizePath", () => {
  it("chỉ đổi pathname mới là sang trang", () => {
    expect(isPageChange("http://a/customers", "http://a/orders")).toBe(true);
    expect(isPageChange("http://a/orders?page=2", "http://a/orders?page=1")).toBe(false);
    expect(isPageChange("http://a/orders/", "http://a/orders")).toBe(false);
  });
  it("bỏ dấu / cuối", () => {
    expect(normalizePath("/orders/")).toBe("/orders");
    expect(normalizePath("/")).toBe("/");
  });
});

describe("isInternalNavigation", () => {
  const current = { href: "http://app.local/orders?page=1", origin: "http://app.local" };
  const click = { button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, defaultPrevented: false };
  const a = (href: string, extra: Partial<{ target: string; hasDownload: boolean }> = {}) => ({
    href,
    target: "",
    hasDownload: false,
    ...extra,
  });

  it("link nội bộ tới trang / query khác", () => {
    expect(isInternalNavigation(a("/customers"), current, click)).toBe(true);
    expect(isInternalNavigation(a("/orders?page=2"), current, click)).toBe(true);
  });
  it("bỏ qua cùng URL, chỉ đổi hash, khác origin", () => {
    expect(isInternalNavigation(a("/orders?page=1"), current, click)).toBe(false);
    expect(isInternalNavigation(a("/orders?page=1#x"), current, click)).toBe(false);
    expect(isInternalNavigation(a("/orders/?page=1"), current, click)).toBe(false);
    expect(isInternalNavigation(a("https://zalo.me/x"), current, click)).toBe(false);
  });
  it("bỏ qua tab mới, phím bổ trợ, chuột giữa, tải file", () => {
    expect(isInternalNavigation(a("/customers", { target: "_blank" }), current, click)).toBe(false);
    expect(isInternalNavigation(a("/customers"), current, { ...click, ctrlKey: true })).toBe(false);
    expect(isInternalNavigation(a("/customers"), current, { ...click, button: 1 })).toBe(false);
    expect(isInternalNavigation(a("/customers"), current, { ...click, defaultPrevented: true })).toBe(false);
    expect(isInternalNavigation(a("/batches/1/export", { hasDownload: true }), current, click)).toBe(false);
    expect(isInternalNavigation(a("/batches/1/export"), current, click)).toBe(false);
    expect(isInternalNavigation(a("/settings/import/template"), current, click)).toBe(false);
  });
});
