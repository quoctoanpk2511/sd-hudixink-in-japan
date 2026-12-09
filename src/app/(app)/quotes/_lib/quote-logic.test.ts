import { describe, expect, it } from "vitest";
import {
  buildOrderQuoteText,
  groupByCustomerOrder,
  isBelowFloor,
  lineDisplayName,
  parseQuoteForm,
  parseRespondForm,
  priceFloor,
  sortWaitingOldestFirst,
} from "./quote-logic";

const row = (customerId: string, salesOrderId: string, id: string) => ({
  id,
  customerId,
  customerName: `KH ${customerId}`,
  salesOrderId,
  soNumber: `SO-${salesOrderId}`,
});

describe("groupByCustomerOrder", () => {
  it("gom theo khách rồi theo đơn, giữ thứ tự xuất hiện", () => {
    const groups = groupByCustomerOrder([
      row("a", "1", "x1"),
      row("b", "2", "x2"),
      row("a", "3", "x3"),
      row("a", "1", "x4"),
    ]);
    expect(groups.map((g) => g.customerId)).toEqual(["a", "b"]);
    expect(groups[0].orders.map((o) => o.salesOrderId)).toEqual(["1", "3"]);
    expect(groups[0].orders[0].lines.map((l) => l.id)).toEqual(["x1", "x4"]);
  });

  it("rỗng -> rỗng", () => {
    expect(groupByCustomerOrder([])).toEqual([]);
  });
});

describe("price floor", () => {
  it("cộng giá vốn + cước + đóng gói; thiếu giá vốn thì null", () => {
    expect(priceFloor({ unitCostVnd: 100_000, estShipping: 20_000, estPacking: 10_000 })).toBe(130_000);
    expect(priceFloor({ unitCostVnd: 100_000, estShipping: null, estPacking: null })).toBe(100_000);
    expect(priceFloor({ unitCostVnd: null, estShipping: 20_000, estPacking: 10_000 })).toBeNull();
  });

  it("chỉ cảnh báo khi giá nhỏ hơn giá sàn", () => {
    expect(isBelowFloor(129_999, 130_000)).toBe(true);
    expect(isBelowFloor(130_000, 130_000)).toBe(false);
    expect(isBelowFloor(null, 130_000)).toBe(false);
    expect(isBelowFloor(1, null)).toBe(false);
  });
});

describe("lineDisplayName", () => {
  it("ghép biến thể, bỏ 'Mặc định', fallback lời khách", () => {
    expect(lineDisplayName("Curel Gel", "150ml", "curel")).toBe("Curel Gel 150ml");
    expect(lineDisplayName("Curel Gel", "Mặc định", "curel")).toBe("Curel Gel");
    expect(lineDisplayName(null, null, "son dior")).toBe("son dior");
  });
});

describe("parseQuoteForm", () => {
  it("báo giá cả đơn: lấy các dòng đã tick kèm giá", () => {
    const fd = new FormData();
    fd.append("ids", "a");
    fd.append("ids", "b");
    fd.set("price:a", "320000");
    fd.set("price:b", "520000");
    fd.set("price:c", "1");
    expect(parseQuoteForm(fd).items).toEqual([
      { orderItemId: "a", unitPriceVnd: "320000" },
      { orderItemId: "b", unitPriceVnd: "520000" },
    ]);
  });

  it("báo giá một dòng bỏ qua các tick khác; thiếu giá -> undefined", () => {
    const fd = new FormData();
    fd.append("ids", "a");
    fd.set("intent", "line:b");
    fd.set("price:b", "");
    expect(parseQuoteForm(fd).items).toEqual([{ orderItemId: "b", unitPriceVnd: undefined }]);
  });
});

describe("parseRespondForm", () => {
  it("cả đơn", () => {
    const fd = new FormData();
    fd.append("ids", "a");
    fd.append("ids", "b");
    fd.set("intent", "accept");
    fd.set("note", "khách OK qua Zalo");
    expect(parseRespondForm(fd)).toEqual({ itemIds: ["a", "b"], accepted: true, note: "khách OK qua Zalo" });
  });

  it("một dòng, từ chối", () => {
    const fd = new FormData();
    fd.set("intent", "reject:z");
    expect(parseRespondForm(fd)).toEqual({ itemIds: ["z"], accepted: false, note: "" });
  });

  it("intent lạ -> null", () => {
    const fd = new FormData();
    fd.set("intent", "foo");
    expect(parseRespondForm(fd)).toBeNull();
  });
});

describe("buildOrderQuoteText", () => {
  it("bỏ dòng chưa có giá, rỗng nếu không còn dòng", () => {
    const text = buildOrderQuoteText("Chị Xuân", "SO-1", [
      { name: "Curel", qty: 1, unitPrice: 320_000 },
      { name: "Khác", qty: 1, unitPrice: null },
    ]);
    expect(text).toContain("Chị Xuân ơi, đơn SO-1");
    expect(text).not.toContain("Khác");
    expect(buildOrderQuoteText("A", "SO-2", [{ name: "x", qty: 1, unitPrice: null }])).toBe("");
  });
});

describe("sortWaitingOldestFirst", () => {
  const order = (id: string, ...days: number[]) => ({ id, lines: days.map((d) => ({ daysWaiting: d })) });
  it("khách và đơn có báo giá lâu nhất lên trước", () => {
    const customers = [
      { id: "A", orders: [order("A1", 1), order("A2", 2)] },
      { id: "B", orders: [order("B1", 0, 9)] },
      { id: "C", orders: [order("C1", 5)] },
    ];
    sortWaitingOldestFirst(customers);
    expect(customers.map((c) => c.id)).toEqual(["B", "C", "A"]);
    expect(customers[2].orders.map((o) => o.id)).toEqual(["A2", "A1"]);
  });
  it("giữ nguyên thứ tự khi bằng nhau, không lỗi khi rỗng", () => {
    const customers = [
      { id: "X", orders: [order("X1", 3)] },
      { id: "Y", orders: [order("Y1", 3)] },
    ];
    expect(sortWaitingOldestFirst(customers).map((c) => c.id)).toEqual(["X", "Y"]);
    expect(sortWaitingOldestFirst([])).toEqual([]);
  });
});
