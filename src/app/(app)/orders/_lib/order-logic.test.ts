import { describe, expect, it } from "vitest";
import {
  commonNextStatuses,
  depositRemaining,
  formatQty,
  groupByStatus,
  isAwaitingDeposit,
  parseItemRows,
  isItemEditable,
  planCancelOrder,
  sanitizeSearch,
  toRpcItems,
  todayISO,
} from "./order-logic";

function fd(entries: [string, string][]) {
  const f = new FormData();
  for (const [k, v] of entries) f.append(k, v);
  return f;
}

describe("parseItemRows", () => {
  it("ghép field lặp theo thứ tự và bỏ dòng trống", () => {
    const rows = parseItemRows(
      fd([
        ["item_text", "kem mắt elixir"], ["item_variant", ""], ["item_label", ""], ["item_qty", "2"], ["item_note", ""],
        ["item_text", ""], ["item_variant", ""], ["item_label", ""], ["item_qty", "1"], ["item_note", ""],
        ["item_text", "  "], ["item_variant", "v-1"], ["item_label", "Curel 150ml"], ["item_qty", ""], ["item_note", " gấp "],
      ]),
    );
    expect(rows).toEqual([
      { requestedText: "kem mắt elixir", variantId: "", qty: "2", note: "" },
      { requestedText: "Curel 150ml", variantId: "v-1", qty: "1", note: "gấp" },
    ]);
  });
  it("rỗng khi không có field", () => {
    expect(parseItemRows(new FormData())).toEqual([]);
  });
});

describe("toRpcItems", () => {
  it("đổi sang snake_case", () => {
    expect(toRpcItems([{ requestedText: "a", variantId: null, qty: 2, note: null }])).toEqual([
      { requested_text: "a", variant_id: null, qty: 2, note: null },
    ]);
  });
});

describe("cọc", () => {
  it("Chờ cọc khi cọc > 0 và chưa đủ", () => {
    expect(isAwaitingDeposit(100000, 0)).toBe(true);
    expect(isAwaitingDeposit(100000, 99999)).toBe(true);
    expect(isAwaitingDeposit(100000, 100000)).toBe(false);
    expect(isAwaitingDeposit(0, 0)).toBe(false);
    expect(isAwaitingDeposit(null, null)).toBe(false);
  });
  it("còn thiếu", () => {
    expect(depositRemaining(100000, 30000)).toBe(70000);
    expect(depositRemaining(100000, 150000)).toBe(0);
  });
});

describe("groupByStatus", () => {
  it("đếm theo vòng đời", () => {
    expect(groupByStatus([{ status: "PURCHASED" }, { status: "WISHLIST" }, { status: "PURCHASED" }])).toEqual([
      { status: "WISHLIST", count: 1 },
      { status: "PURCHASED", count: 2 },
    ]);
  });
});

describe("commonNextStatuses", () => {
  const perms = ["order.update", "order.cancel", "status.jp"];
  it("giao các tập đích", () => {
    expect(commonNextStatuses(["CONFIRMED", "WISHLIST"], perms)).toEqual(["CANCELLED"]);
    expect(commonNextStatuses(["CONFIRMED"], perms)).toEqual(["WISHLIST", "PURCHASED", "OUT_OF_STOCK", "CANCELLED"]);
  });
  it("rỗng khi không chọn hoặc thiếu quyền", () => {
    expect(commonNextStatuses([], perms)).toEqual([]);
    expect(commonNextStatuses(["SHIPPED"], perms)).toEqual([]);
  });
});

describe("planCancelOrder", () => {
  it("tách dòng huỷ được / bị chặn / đã huỷ", () => {
    const r = planCancelOrder([
      { id: "a", status: "CONFIRMED" },
      { id: "b", status: "CANCELLED" },
      { id: "c", status: "SHIPPED" },
      { id: "d", status: "TRANSFERRED" },
    ]);
    expect(r).toEqual({ cancellableIds: ["a"], blocking: ["c"] });
  });
});

describe("tiện ích", () => {
  it("sanitizeSearch", () => {
    expect(sanitizeSearch(" a,b(c)%  d ")).toBe("a b c d");
    expect(sanitizeSearch(undefined)).toBe("");
  });
  it("formatQty", () => {
    expect(formatQty(2)).toBe("2");
    expect(formatQty(1.5)).toBe("1,5");
  });
  it("todayISO theo giờ VN", () => {
    expect(todayISO(new Date("2026-12-08T20:00:00Z"))).toBe("2026-12-09");
  });
});

describe("isItemEditable", () => {
  it("dòng đã chuyển khách không sửa được", () => {
    expect(isItemEditable("PURCHASED")).toBe(true);
    expect(isItemEditable("TRANSFERRED")).toBe(false);
    expect(isItemEditable("CANCELLED")).toBe(false);
  });
});
