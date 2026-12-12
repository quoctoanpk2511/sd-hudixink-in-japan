import { describe, expect, it } from "vitest";
import { pickTab, visibleTabs } from "./settings-tabs";

const none = { fx: false, markup: false, write: false, import: false, backup: false };

describe("settings tabs", () => {
  it("Super Admin (settings.write) thấy đủ 5 tab theo thứ tự", () => {
    expect(visibleTabs({ fx: true, markup: true, write: true, import: true, backup: true })).toEqual([
      "pricing",
      "defaults",
      "payment",
      "security",
      "data",
    ]);
  });
  it("chỉ có settings.markup: chỉ thấy tab giá", () => {
    expect(visibleTabs({ ...none, markup: true })).toEqual(["pricing"]);
  });
  it("có quyền nhập dữ liệu nhưng không sửa cài đặt: thêm tab Dữ liệu", () => {
    expect(visibleTabs({ ...none, fx: true, import: true })).toEqual(["pricing", "data"]);
  });
  it("chọn tab theo ?tab=, tab lạ hoặc không được phép thì về tab đầu", () => {
    const visible = visibleTabs({ ...none, fx: true, import: true });
    expect(pickTab("data", visible)).toBe("data");
    expect(pickTab(["data", "x"], visible)).toBe("data");
    expect(pickTab("payment", visible)).toBe("pricing");
    expect(pickTab(undefined, visible)).toBe("pricing");
    expect(pickTab("data", [])).toBeNull();
  });
});
