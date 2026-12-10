import { describe, expect, it } from "vitest";
import { MESSAGES } from "@/i18n/messages";
import { createTranslator } from "@/i18n/translate";
import { formatVND } from "@/lib/format";
import { describeHistory, formatDateTime, type HistoryRow } from "./history";

const base: HistoryRow = {
  id: 1,
  order_item_id: "i1",
  field: "status",
  old_value: "CONFIRMED",
  new_value: "PURCHASED",
  note: null,
  changed_at: "2026-12-08T10:30:00Z",
  changed_by: "u1",
};
const ctx = { batchCodes: new Map([["b1", "B-001"]]) };
const users = new Map([["u1", "Lan"]]);
const t = createTranslator(MESSAGES.vi);

describe("describeHistory", () => {
  it("dịch trạng thái hàng", () => {
    const e = describeHistory(base, ctx, users, t);
    expect(e).toMatchObject({ title: "Trạng thái hàng", from: "Đã xác nhận đặt", to: "Đã mua", by: "Lan" });
  });
  it("định dạng giá và đợt", () => {
    expect(describeHistory({ ...base, field: "unit_price_vnd", old_value: null, new_value: "455000" }, ctx, users, t)).toMatchObject({
      from: null,
      to: formatVND(455000),
    });
    expect(describeHistory({ ...base, field: "batch_id", old_value: null, new_value: "b1" }, ctx, users, t).to).toBe("B-001");
  });
  it("dịch sang tiếng Anh", () => {
    const en = createTranslator(MESSAGES.en);
    expect(describeHistory(base, ctx, users, en)).toMatchObject({ title: "Item status", from: "Confirmed", to: "Procured" });
  });
  it("người dùng lạ -> null", () => {
    expect(describeHistory({ ...base, changed_by: null }, ctx, users, t).by).toBeNull();
  });
});

describe("formatDateTime", () => {
  it("theo giờ VN", () => {
    expect(formatDateTime("2026-12-08T10:30:00Z")).toBe("08/12/2026 17:30");
  });
});
