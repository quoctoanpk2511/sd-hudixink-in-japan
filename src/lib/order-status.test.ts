import { describe, expect, it } from "vitest";
import {
  ITEM_STATUSES,
  ITEM_TRANSITIONS,
  PRICE_STATUSES,
  STATUS_PERMISSION,
  allowedNextStatuses,
  isGoneStatus,
  isStockItem,
} from "./order-status";

describe("ITEM_TRANSITIONS", () => {
  it("phủ mọi trạng thái, đích hợp lệ", () => {
    for (const s of ITEM_STATUSES) {
      expect(ITEM_TRANSITIONS[s]).toBeDefined();
      for (const to of ITEM_TRANSITIONS[s]) expect(ITEM_STATUSES).toContain(to);
    }
  });
  it("khớp bảng §1.2", () => {
    expect(ITEM_TRANSITIONS.WISHLIST).toContain("CONFIRMED");
    expect(ITEM_TRANSITIONS.CONFIRMED).toEqual(
      expect.arrayContaining(["WISHLIST", "PURCHASED", "OUT_OF_STOCK"]),
    );
    expect(ITEM_TRANSITIONS.PACKED).toEqual(expect.arrayContaining(["PURCHASED", "SHIPPED"]));
    expect(ITEM_TRANSITIONS.SHIPPED).toEqual(["ARRIVED_VN"]);
    expect(ITEM_TRANSITIONS.DELIVERED).toEqual(["COMPLETED", "RETURNED"]);
  });
  it("chỉ các bước trước SHIPPED được huỷ", () => {
    for (const s of ["WISHLIST", "CONFIRMED", "OUT_OF_STOCK", "PURCHASED", "PACKED"] as const) {
      expect(ITEM_TRANSITIONS[s]).toContain("CANCELLED");
    }
    for (const s of ["SHIPPED", "ARRIVED_VN", "DELIVERED", "COMPLETED"] as const) {
      expect(ITEM_TRANSITIONS[s]).not.toContain("CANCELLED");
    }
  });
  it("trạng thái cuối không đi tiếp", () => {
    expect(ITEM_TRANSITIONS.COMPLETED).toEqual([]);
    expect(ITEM_TRANSITIONS.CANCELLED).toEqual([]);
    expect(ITEM_TRANSITIONS.RETURNED).toEqual([]);
    expect(ITEM_TRANSITIONS.TRANSFERRED).toEqual([]);
  });
  it("trạng thái giá khớp DB", () => {
    expect(PRICE_STATUSES).toEqual(["NOT_PRICED", "QUOTED", "ACCEPTED", "REJECTED"]);
  });
});

describe("allowedNextStatuses", () => {
  it("không quyền -> rỗng", () => {
    expect(allowedNextStatuses("CONFIRMED", [])).toEqual([]);
  });
  it("Admin VN (order.update) chuyển WISHLIST <-> CONFIRMED nhưng không mua", () => {
    expect(allowedNextStatuses("CONFIRMED", ["order.update"])).toEqual(["WISHLIST"]);
    expect(allowedNextStatuses("WISHLIST", ["order.update"])).toEqual(["CONFIRMED"]);
  });
  it("Admin JP (status.jp) mua / hết hàng / đóng gói / chuyển", () => {
    expect(allowedNextStatuses("CONFIRMED", ["status.jp"]).sort()).toEqual(["OUT_OF_STOCK", "PURCHASED"]);
    expect(allowedNextStatuses("PACKED", ["status.jp"]).sort()).toEqual(["PURCHASED", "SHIPPED"]);
  });
  it("status.vn cho ARRIVED_VN -> DELIVERED", () => {
    expect(allowedNextStatuses("ARRIVED_VN", ["status.vn"])).toEqual(["DELIVERED"]);
    expect(allowedNextStatuses("ARRIVED_VN", ["status.jp"])).toEqual([]);
  });
  it("COMPLETED là việc của hệ thống, không chọn tay", () => {
    expect(STATUS_PERMISSION.COMPLETED).toBeUndefined();
    expect(allowedNextStatuses("DELIVERED", ["status.vn", "order.cancel"])).toEqual(["RETURNED"]);
  });
  it("huỷ cần order.cancel", () => {
    expect(allowedNextStatuses("PURCHASED", ["order.cancel"])).toEqual(["CANCELLED"]);
  });
  it("trạng thái lạ -> rỗng", () => {
    expect(allowedNextStatuses("???", ["status.jp"])).toEqual([]);
  });
});

describe("isGoneStatus / isStockItem", () => {
  it("huỷ và đã chuyển khách là dòng không còn thuộc khách", () => {
    expect(isGoneStatus("CANCELLED")).toBe(true);
    expect(isGoneStatus("TRANSFERRED")).toBe(true);
    expect(isGoneStatus("RETURNED")).toBe(false);
    expect(isGoneStatus("PURCHASED")).toBe(false);
  });
  it("không ai chọn tay được TRANSFERRED", () => {
    const all = ["order.update", "order.cancel", "status.jp", "status.vn"];
    for (const s of ITEM_STATUSES) expect(allowedNextStatuses(s, all)).not.toContain("TRANSFERRED");
  });
  it("hàng tồn: từ chối giá + đã mua, chưa giao", () => {
    for (const s of ["PURCHASED", "PACKED", "SHIPPED", "ARRIVED_VN"]) {
      expect(isStockItem({ status: s, price_status: "REJECTED" })).toBe(true);
    }
    expect(isStockItem({ status: "PURCHASED", price_status: "QUOTED" })).toBe(false);
    expect(isStockItem({ status: "CONFIRMED", price_status: "REJECTED" })).toBe(false);
    expect(isStockItem({ status: "TRANSFERRED", price_status: "REJECTED" })).toBe(false);
    expect(isStockItem({ status: "CANCELLED", price_status: "REJECTED" })).toBe(false);
  });
});
