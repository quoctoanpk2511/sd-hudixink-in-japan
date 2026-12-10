import { describe, expect, it } from "vitest";
import { boardColumns, canDrop } from "./board";

describe("bảng Kanban", () => {
  it("cột huỷ / trả hàng chỉ hiện khi có quyền order.cancel", () => {
    expect(boardColumns(["status.jp"])).not.toContain("CANCELLED");
    expect(boardColumns(["order.cancel"])).toEqual(expect.arrayContaining(["RETURNED", "CANCELLED"]));
  });
  it("chỉ thả được theo luồng hợp lệ và đủ quyền", () => {
    expect(canDrop("CONFIRMED", "PURCHASED", ["status.jp"])).toBe(true);
    expect(canDrop("CONFIRMED", "PURCHASED", ["status.vn"])).toBe(false);
    expect(canDrop("CONFIRMED", "DELIVERED", ["status.jp", "status.vn"])).toBe(false);
    expect(canDrop("PURCHASED", "PURCHASED", ["status.jp"])).toBe(false);
    expect(canDrop("SHIPPED", "CANCELLED", ["order.cancel"])).toBe(false);
  });
  it("không bao giờ cho thả vào trạng thái hệ thống", () => {
    expect(canDrop("DELIVERED", "COMPLETED", ["order.update", "status.vn"])).toBe(false);
    expect(canDrop("ARRIVED_VN", "TRANSFERRED", ["order.update"])).toBe(false);
  });
});
