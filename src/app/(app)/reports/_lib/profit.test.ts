import { describe, expect, it } from "vitest";
import { groupTotals, isCountable, itemVariance, lastMonths, monthTotals, previousMonth, totals, type ReportItem } from "./profit";

const item = (o: Partial<ReportItem> = {}): ReportItem => ({
  id: "1",
  order_date: "2026-12-05",
  variant_id: "v1",
  product_name: "Kem chống nắng",
  brand_name: "Anessa",
  batch_id: null,
  batch_code: null,
  so_number: "SO-1",
  sales_order_id: "o1",
  line_no: 1,
  requested_text: "kcn",
  qty: 2,
  status: "DELIVERED",
  price_status: "ACCEPTED",
  needs_review: false,
  is_complete: true,
  line_amount_vnd: 1_000_000,
  revenue_vnd: 1_000_000,
  total_cost_vnd: 800_000,
  gross_profit_vnd: 200_000,
  unit_cost_vnd: 350_000,
  est_unit_shipping_vnd: 30_000,
  est_unit_packing_vnd: 10_000,
  ...o,
});

describe("totals", () => {
  it("doanh thu chỉ tính dòng đã đồng ý; dòng báo giá vào dự kiến; lợi nhuận chỉ từ dòng đủ dữ liệu", () => {
    const r = totals([
      item(),
      item({ price_status: "QUOTED", revenue_vnd: null, line_amount_vnd: 500_000, is_complete: false, total_cost_vnd: 400_000, gross_profit_vnd: null }),
      item({ revenue_vnd: 600_000, is_complete: false, total_cost_vnd: null, gross_profit_vnd: null }),
    ]);
    expect(r).toMatchObject({ items: 3, qty: 6, revenue: 1_600_000, expected: 500_000, cost: 800_000, profit: 200_000, incomplete: 2 });
    expect(r.margin).toBeCloseTo(0.2);
  });
  it("bỏ dòng huỷ, trả hàng, chuyển khách, khách từ chối", () => {
    const gone = [item({ status: "CANCELLED" }), item({ status: "RETURNED" }), item({ status: "TRANSFERRED" }), item({ price_status: "REJECTED" })];
    expect(gone.some(isCountable)).toBe(false);
    expect(totals(gone)).toMatchObject({ items: 0, revenue: 0, profit: null, margin: null });
  });
  it("không có quyền xem lợi nhuận (NULL) thì không biến thành 0", () => {
    expect(totals([item({ total_cost_vnd: null, gross_profit_vnd: null })])).toMatchObject({ cost: null, profit: null, margin: null });
  });
});

describe("gom nhóm", () => {
  it("theo khoá, doanh thu giảm dần", () => {
    const rows = groupTotals([item(), item({ brand_name: "DHC", revenue_vnd: 3_000_000 }), item()], (i) => ({ key: i.brand_name ?? "", label: i.brand_name ?? "" }));
    expect(rows.map((r) => [r.key, r.revenue])).toEqual([["DHC", 3_000_000], ["Anessa", 2_000_000]]);
  });
  it("theo tháng, mới nhất trước", () => {
    expect(monthTotals([item({ order_date: "2025-12-31" }), item({ order_date: "2026-01-01" })]).map((r) => r.label)).toEqual(["01/2026", "12/2025"]);
  });
  it("lùi tháng qua năm và lấp tháng trống bằng 0", () => {
    expect(previousMonth("2026-01")).toBe("2025-12");
    expect(lastMonths(monthTotals([item({ order_date: "2025-12-31" })]), "2026-01", 3)).toEqual([
      { key: "2025-11", label: "11/2025", revenue: 0 },
      { key: "2025-12", label: "12/2025", revenue: 1_000_000 },
      { key: "2026-01", label: "01/2026", revenue: 0 },
    ]);
  });
});

describe("ước tính so với thực tế", () => {
  it("chênh lệch = thực tế - ước tính", () => {
    // ước tính: 1.000.000 - 2 × (350.000 + 30.000 + 10.000) = 220.000
    expect(itemVariance(item())).toEqual({ estimated: 220_000, actual: 200_000, diff: -20_000 });
  });
  it("thiếu bất kỳ số nào thì không ước đoán", () => {
    expect(itemVariance(item({ est_unit_packing_vnd: null }))).toBeNull();
    expect(itemVariance(item({ is_complete: false }))).toBeNull();
    expect(itemVariance(item({ gross_profit_vnd: null }))).toBeNull();
  });
});
