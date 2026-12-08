import { describe, expect, it } from "vitest";
import { groupByProduct, parseOutOfStockIntent, parsePurchaseForm, purchaseTotals } from "./purchase-logic";

const line = (id: string, groupKey: string, name: string, qty: number) => ({ id, groupKey, name, qty });

describe("groupByProduct", () => {
  it("gom theo biến thể, cộng số lượng, xếp theo tên", () => {
    const groups = groupByProduct([
      line("1", "v2", "Curel", 1),
      line("2", "v1", "Anessa", 2),
      line("3", "v2", "Curel", 3),
    ]);
    expect(groups.map((g) => g.name)).toEqual(["Anessa", "Curel"]);
    expect(groups[1].totalQty).toBe(4);
    expect(groups[1].lines.map((l) => l.id)).toEqual(["1", "3"]);
  });
});

describe("purchaseTotals", () => {
  it("quy VND theo tỷ giá từng đơn vị, đếm dòng thiếu giá", () => {
    expect(
      purchaseTotals(
        [
          { qty: 2, unitCostJpy: 1980 },
          { qty: 1, unitCostJpy: null },
        ],
        170,
      ),
    ).toEqual({ jpy: 3960, vnd: 2 * 336_600, missingCost: 1 });
  });
});

describe("parsePurchaseForm", () => {
  it("map các dòng đã tick kèm giá và số lượng", () => {
    const fd = new FormData();
    fd.set("vendorId", "v");
    fd.set("purchaseDate", "2026-12-08");
    fd.set("note", "");
    fd.append("ids", "a");
    fd.append("ids", "b");
    fd.set("qty:a", "2");
    fd.set("cost:a", "1980");
    fd.set("qty:b", "1");
    fd.set("cost:b", "");
    const p = parsePurchaseForm(fd);
    expect(p.vendorId).toBe("v");
    expect(p.items).toEqual([
      { orderItemId: "a", qty: "2", unitCostJpy: "1980" },
      { orderItemId: "b", qty: "1", unitCostJpy: undefined },
    ]);
  });
});

describe("parseOutOfStockIntent", () => {
  it("nhận dạng oos:<id>", () => {
    const fd = new FormData();
    fd.set("intent", "oos:abc");
    expect(parseOutOfStockIntent(fd)).toBe("abc");
    fd.set("intent", "create");
    expect(parseOutOfStockIntent(fd)).toBeNull();
    fd.set("intent", "oos:");
    expect(parseOutOfStockIntent(fd)).toBeNull();
  });
});
