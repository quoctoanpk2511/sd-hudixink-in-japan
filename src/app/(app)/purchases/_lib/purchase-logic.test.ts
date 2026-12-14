import { describe, expect, it } from "vitest";
import {
  purchaseTotalJpy,
  buildShoppingList,
  groupByProduct,
  parseOutOfStockIntent,
  parsePurchaseForm,
  parsePurchasePreset,
  purchaseTotals,
  shoppingToPurchaseHref,
} from "./purchase-logic";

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
    ).toEqual({ amount: 3960, vnd: 2 * 336_600, missingCost: 1 });
  });
  it("chế độ VND: hệ số 1, tổng VND bằng tổng tiền", () => {
    expect(purchaseTotals([{ qty: 3, unitCostJpy: 250_000 }], 1)).toEqual({ amount: 750_000, vnd: 750_000, missingCost: 0 });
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

describe("buildShoppingList", () => {
  const V1 = "aaaaaaaa-0000-4000-8000-000000000001";
  const V2 = "aaaaaaaa-0000-4000-8000-000000000002";
  const line = (id: string, variantId: string | null, name: string, qty = 1) => ({
    id,
    groupKey: variantId ?? `text:${name}`,
    variantId,
    name,
    qty,
  });
  const hist = (variantId: string, vendorId: string, vendorName: string, unitCostJpy: number | null, purchaseDate: string) => ({
    variantId,
    vendorId,
    vendorName,
    unitCostJpy,
    purchaseDate,
  });

  it("gom theo nơi từng mua; món mua ở 2 nơi hiện ở cả 2; món chưa mua vào 'Chưa rõ nơi mua' ở cuối", () => {
    const list = buildShoppingList(
      [line("1", "va", "Anessa", 2), line("2", "va", "Anessa", 1), line("3", "vb", "Melano"), line("4", null, "Kem lạ")],
      [
        hist("va", V1, "Matsukiyo", 1980, "2026-11-01"),
        hist("vb", V1, "Matsukiyo", 1200, "2026-11-01"),
        hist("vb", V2, "Don Quijote", 1100, "2026-11-20"),
      ],
    );
    expect(list.map((v) => v.vendorName)).toEqual(["Matsukiyo", "Don Quijote", "Chưa rõ nơi mua"]);
    const matsu = list[0];
    expect(matsu.items.map((i) => [i.name, i.totalQty, i.lastCostJpy])).toEqual([
      ["Anessa", 3, 1980],
      ["Melano", 1, 1200],
    ]);
    expect(matsu.items[1].cheaperAt).toEqual({ vendorName: "Don Quijote", costJpy: 1100 });
    expect(list[1].items[0].cheaperAt).toBeNull();
    expect(list[2].vendorId).toBeNull();
    expect(list[2].items.map((i) => i.name)).toEqual(["Kem lạ"]);
  });

  it("lấy giá lần mua gần nhất ở mỗi nơi và đếm số lần mua", () => {
    const [v] = buildShoppingList(
      [line("1", "va", "Anessa")],
      [hist("va", V1, "Matsukiyo", 2000, "2026-10-01"), hist("va", V1, "Matsukiyo", 1800, "2026-11-15"), hist("va", V1, "Matsukiyo", 1900, "2026-11-01")],
    );
    expect(v.items[0]).toMatchObject({ lastCostJpy: 1800, lastDate: "2026-11-15", timesBought: 3 });
  });

  it("không có giá vốn (thiếu quyền) thì không so rẻ hơn", () => {
    const list = buildShoppingList(
      [line("1", "va", "Anessa")],
      [hist("va", V1, "Matsukiyo", null, "2026-11-01"), hist("va", V2, "Don Quijote", null, "2026-11-02")],
    );
    expect(list.every((v) => v.items.every((i) => i.cheaperAt === null && i.lastCostJpy === null))).toBe(true);
  });

  it("không có dòng nào thì danh sách rỗng", () => {
    expect(buildShoppingList([], [])).toEqual([]);
  });
});

describe("shoppingToPurchaseHref / parsePurchasePreset", () => {
  const A = "11111111-1111-4111-8111-111111111111";
  const B = "22222222-2222-4222-8222-222222222222";
  it("dựng và đọc lại tham số", () => {
    const href = shoppingToPurchaseHref(A, [A, B]);
    expect(href).toBe(`/purchases/new?vendor=${A}&items=${A}%2C${B}`);
    const sp = Object.fromEntries(new URL(href, "http://x").searchParams);
    expect(parsePurchasePreset(sp)).toEqual({ vendorId: A, orderItemIds: [A, B] });
  });
  it("không có cửa hàng / dòng", () => {
    expect(shoppingToPurchaseHref(null, [])).toBe("/purchases/new");
  });
  it("bỏ giá trị không hợp lệ và trùng", () => {
    expect(parsePurchasePreset({ vendor: "x", items: `${A},bad,${A}` })).toEqual({ vendorId: null, orderItemIds: [A] });
    expect(parsePurchasePreset({})).toEqual({ vendorId: null, orderItemIds: [] });
  });
});

describe("purchaseTotalJpy", () => {
  it("cộng qty × giá", () => {
    expect(purchaseTotalJpy([{ qty: 2, unitCostJpy: 1000 }, { qty: 1, unitCostJpy: 500 }])).toBe(2500);
  });
  it("phiếu không có dòng", () => {
    expect(purchaseTotalJpy([])).toBe(0);
  });
  it("có dòng bị ẩn giá thì không ra tổng", () => {
    expect(purchaseTotalJpy([{ qty: 2, unitCostJpy: 1000 }, { qty: 1, unitCostJpy: null }])).toBeNull();
  });
});
