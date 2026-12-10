import { describe, expect, it } from "vitest";
import {
  allocateCost,
  batchSummary,
  chargeableWeightKg,
  costVndPerUnit,
  lineFinancials,
  resolveMarkup,
  shippingFee,
  suggestedPrice,
  volumetricWeightKg,
  type LineInput,
} from "./finance";

const line = (o: Partial<LineInput> = {}): LineInput => ({
  qty: 2,
  unitPrice: 500000,
  unitCostJpy: 1000,
  fxRate: 170,
  unitShipping: 20000,
  unitPacking: 10000,
  priceStatus: "ACCEPTED",
  status: "PURCHASED",
  ...o,
});

describe("cost / suggested price", () => {
  it("cost per unit", () => {
    expect(costVndPerUnit(1980, 170)).toBe(336600);
    expect(costVndPerUnit(1980, 170.5)).toBe(337590);
    expect(costVndPerUnit(333, 170.5)).toBe(56777); // 56,776.5 -> half-up
    expect(costVndPerUnit(1500, 165.003)).toBe(247505); // 247,504.5 -> half-up
  });
  it("rounds per unit before multiplying by qty", () => {
    const f = lineFinancials(
      line({ qty: 2, unitCostJpy: 333, fxRate: 170.5, unitShipping: 0, unitPacking: 0 }),
    );
    expect(f.totalCost).toBe(2 * 56777);
  });
  it("unitOther adds to cost, null -> 0, does not affect isComplete", () => {
    expect(lineFinancials(line({ unitOther: 5000 })).totalCost).toBe(
      2 * (170000 + 20000 + 10000 + 5000),
    );
    expect(lineFinancials(line({ unitOther: null })).totalCost).toBe(400000);
    expect(lineFinancials(line({ unitOther: null })).isComplete).toBe(true);
  });
  it("PLAN example -> 455,000", () => {
    expect(suggestedPrice({ unitCostJpy: 1980, estShipping: 30000 })).toBe(455000);
  });
  it("exact multiple of rounding is not rounded up", () => {
    // base 100000 x 1.2 = 120000 (multiple of 5000)
    expect(suggestedPrice({ unitCostJpy: 0, estShipping: 90000, estPacking: 10000 })).toBe(120000);
    // base 250000 * 1.2 = 300000
    expect(suggestedPrice({ unitCostJpy: 0, estShipping: 240000 })).toBe(300000);
  });
  it("one dong above a multiple rounds up", () => {
    expect(suggestedPrice({ unitCostJpy: 0, estShipping: 90001, estPacking: 10000 })).toBe(125000);
  });
  it("custom markup, fx, rounding; fractional markup", () => {
    expect(
      suggestedPrice({
        unitCostJpy: 1000,
        fxRate: 160,
        estShipping: 0,
        estPacking: 0,
        markupPercent: 0,
        rounding: 1000,
      }),
    ).toBe(160000);
    expect(
      suggestedPrice({
        unitCostJpy: 0,
        estShipping: 0,
        estPacking: 100000,
        markupPercent: 12.5,
        rounding: 1,
      }),
    ).toBe(112500);
  });
  it("markup precedence", () => {
    expect(resolveMarkup(30, 10, 25)).toBe(30);
    expect(resolveMarkup(null, 10, 25)).toBe(10);
    expect(resolveMarkup(null, 0, 25)).toBe(0);
    expect(resolveMarkup(null, null, 25)).toBe(25);
    expect(resolveMarkup(null, null, null)).toBe(20);
    expect(resolveMarkup(0, 10, 25)).toBe(0);
    expect(resolveMarkup(undefined, undefined, undefined, 15)).toBe(15);
  });
});

describe("lineFinancials", () => {
  it("complete line", () => {
    const f = lineFinancials(line());
    expect(f.revenue).toBe(1000000);
    expect(f.totalCost).toBe(2 * (170000 + 20000 + 10000));
    expect(f.grossProfit).toBe(600000);
    expect(f.margin).toBeCloseTo(0.6);
    expect(f.isComplete).toBe(true);
  });
  it("zero qty -> zeros, margin null", () => {
    const f = lineFinancials(line({ qty: 0 }));
    expect(f.revenue).toBe(0);
    expect(f.totalCost).toBe(0);
    expect(f.margin).toBeNull();
  });
  it("missing data -> null, no estimation", () => {
    const f = lineFinancials(line({ unitShipping: null }));
    expect(f.totalCost).toBeNull();
    expect(f.grossProfit).toBeNull();
    expect(f.margin).toBeNull();
    expect(f.isComplete).toBe(false);
    expect(lineFinancials(line({ unitPrice: null })).revenue).toBeNull();
    expect(lineFinancials(line({ unitCostJpy: null })).isComplete).toBe(false);
    expect(lineFinancials(line({ fxRate: null })).isComplete).toBe(false);
    expect(lineFinancials(line({ unitPacking: null })).isComplete).toBe(false);
  });
  it("not accepted -> no revenue/profit, lineAmount and cost still computed", () => {
    const f = lineFinancials(line({ priceStatus: "QUOTED" }));
    expect(f.isComplete).toBe(false);
    expect(f.revenue).toBeNull();
    expect(f.lineAmount).toBe(1000000);
    expect(f.totalCost).toBe(400000);
    expect(f.grossProfit).toBeNull();
    expect(f.margin).toBeNull();
  });
  it("cancelled/returned lines have no revenue and are not complete", () => {
    for (const status of ["CANCELLED", "RETURNED"]) {
      const f = lineFinancials(line({ status }));
      expect(f.revenue).toBeNull();
      expect(f.lineAmount).toBe(1000000);
      expect(f.isComplete).toBe(false);
      expect(f.grossProfit).toBeNull();
    }
  });
  it("margin rounded to 4 decimals", () => {
    const f = lineFinancials(
      line({ qty: 1, unitPrice: 300000, unitCostJpy: 1000, unitShipping: 0, unitPacking: 0 }),
    );
    expect(f.margin).toBe(0.4333);
  });
});

describe("batchSummary", () => {
  it("empty", () => {
    expect(batchSummary([])).toEqual({
      revenue: 0,
      expectedRevenue: 0,
      cost: 0,
      profit: 0,
      margin: null,
      needsReviewCount: 0,
    });
  });
  it("mixed lines", () => {
    const s = batchSummary([
      line(), // complete: rev 1,000,000 cost 400,000
      line({ unitShipping: null }), // accepted, incomplete: rev 1,000,000
      line({ priceStatus: "QUOTED", unitPrice: 300000, qty: 1 }), // expected 300,000, incomplete
      line({ status: "CANCELLED" }),
      line({ status: "RETURNED" }), // not skipped, but no revenue; incomplete
      line({ priceStatus: "QUOTED", unitPrice: 100000, qty: 1, status: "CANCELLED" }),
      line({ priceStatus: "REJECTED" }),
      line({ status: "TRANSFERRED" }), // đã chuyển khách: dòng mới ở đơn kia mới tính
      { ...line(), needsReview: true }, // complete but flagged
    ]);
    expect(s.revenue).toBe(3000000);
    expect(s.expectedRevenue).toBe(300000);
    expect(s.cost).toBe(800000);
    expect(s.profit).toBe(1200000);
    expect(s.margin).toBeCloseTo(0.6);
    expect(s.needsReviewCount).toBe(4); // incomplete, quoted, returned, flagged
  });
  it("margin null when complete revenue is 0", () => {
    expect(batchSummary([line({ unitPrice: 0 })]).margin).toBeNull();
  });
});

describe("shipping", () => {
  const parcels = [
    { weightKg: 2, lengthCm: 50, widthCm: 40, heightCm: 30 }, // 60000/5000 = 12
    { weightKg: 1, lengthCm: 10, widthCm: 10, heightCm: 10 }, // 0.2
  ];
  it("weights", () => {
    expect(volumetricWeightKg(parcels, 5000)).toBeCloseTo(12.2);
    expect(chargeableWeightKg(parcels, "actual")).toBe(3);
    expect(chargeableWeightKg(parcels, "volumetric", 5000)).toBeCloseTo(12.2);
    expect(chargeableWeightKg(parcels, "max", 5000)).toBeCloseTo(12.2);
    expect(chargeableWeightKg([{ weightKg: 5 }], "max")).toBe(5);
    expect(chargeableWeightKg(parcels, "volumetric")).toBeCloseTo(10.1667, 3);
  });
  it("bad divisor throws", () => {
    expect(() => volumetricWeightKg(parcels, 0)).toThrow();
  });
  it("fee with and without min fee", () => {
    expect(shippingFee(2, 100000)).toBe(200000);
    expect(shippingFee(0.5, 100000, 120000)).toBe(120000);
    expect(shippingFee(2, 100000, 120000)).toBe(200000);
    expect(shippingFee(0, 100000, null)).toBe(0);
  });
});

describe("allocateCost", () => {
  const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
  it("by_qty with remainder sums exactly", () => {
    const r = allocateCost(100, [{ qty: 1 }, { qty: 1 }, { qty: 1 }], "by_qty")!;
    expect(sum(r)).toBe(100);
    expect(r).toEqual([34, 33, 33]);
  });
  it("by_weight proportional", () => {
    const r = allocateCost(
      1000,
      [
        { qty: 1, unitWeightKg: 1 },
        { qty: 3, unitWeightKg: 1 },
      ],
      "by_weight",
    )!;
    expect(r).toEqual([250, 750]);
  });
  it("largest remainder picks the biggest fraction", () => {
    const r = allocateCost(
      10,
      [
        { qty: 1, unitWeightKg: 0.26 },
        { qty: 1, unitWeightKg: 0.74 },
      ],
      "by_weight",
    )!;
    expect(r).toEqual([3, 7]);
    expect(sum(r)).toBe(10);
  });
  it("many lines always sum to total", () => {
    const lines = Array.from({ length: 17 }, (_, i) => ({
      qty: i + 1,
      unitWeightKg: 0.13 * (i + 1),
    }));
    for (const total of [0, 1, 7, 99999, 1234567]) {
      expect(sum(allocateCost(total, lines, "by_weight")!)).toBe(total);
      expect(sum(allocateCost(total, lines, "by_qty")!)).toBe(total);
    }
  });
  it("ties in remainder go to earlier lines (exact integer comparison, matches SQL)", () => {
    const lines = [2, 1, 1, 1, 1, 2, 4].map((qty) => ({ qty }));
    expect(allocateCost(1014416, lines, "by_qty")).toEqual([
      169069, 84535, 84535, 84535, 84535, 169069, 338138,
    ]);
  });
  it("zero qty line gets 0", () => {
    expect(allocateCost(100, [{ qty: 0 }, { qty: 2 }], "by_qty")).toEqual([0, 100]);
  });
  it("missing weight under by_weight -> null", () => {
    expect(allocateCost(100, [{ qty: 1, unitWeightKg: 1 }, { qty: 1 }], "by_weight")).toBeNull();
    expect(allocateCost(100, [{ qty: 1, unitWeightKg: null }], "by_weight")).toBeNull();
  });
  it("zero total weight -> null; empty -> []", () => {
    expect(allocateCost(100, [{ qty: 0 }], "by_qty")).toBeNull();
    expect(allocateCost(100, [], "by_qty")).toEqual([]);
  });
  it("non-integer total throws; negative total sums exactly", () => {
    expect(() => allocateCost(10.5, [{ qty: 1 }], "by_qty")).toThrow();
    expect(sum(allocateCost(-100, [{ qty: 1 }, { qty: 1 }, { qty: 1 }], "by_qty")!)).toBe(-100);
  });
});
