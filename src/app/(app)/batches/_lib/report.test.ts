import { describe, expect, it } from "vitest";
import { MESSAGES } from "@/i18n/messages";
import { createTranslator } from "@/i18n/translate";
import {
  isReportLine,
  lineNote,
  matchedProductName,
  missingReasons,
  toBatchReportInput,
  type ReportItemRow,
  type ReportSummaryRow,
} from "./report";

const base: ReportItemRow = {
  id: "1",
  so_number: "SO-0001",
  line_no: 1,
  customer_name: "Lan",
  requested_text: "Kem chống nắng",
  qty: 2,
  product_name: "Anessa",
  variant_label: "60ml",
  variant_id: "v1",
  status: "DELIVERED",
  price_status: "ACCEPTED",
  unit_price_vnd: 500000,
  revenue_vnd: 1000000,
  unit_cost_jpy: 1980,
  unit_cost_vnd: 336600,
  unit_shipping_vnd: 20000,
  unit_packing_vnd: 5000,
  unit_other_vnd: 1000,
  total_cost_vnd: 725200,
  gross_profit_vnd: 274800,
  margin: 0.2748,
  needs_review: false,
  review_reason: null,
  note: null,
  is_complete: true,
};

const summary: ReportSummaryRow = {
  revenue_vnd: 1000000,
  expected_revenue_vnd: 0,
  total_cost_vnd: 725200,
  gross_profit_vnd: 274800,
  margin: 0.2748,
  needs_review_count: 0,
};

const tVi = createTranslator(MESSAGES.vi);
const tEn = createTranslator(MESSAGES.en);
const full = { canViewCost: true, canViewProfit: true };
const batch = { code: "BT-1", name: "Đợt 1", trackingNo: null, carrierName: "EMS" };

describe("báo cáo đợt", () => {
  it("matchedProductName", () => {
    expect(matchedProductName(base)).toBe("Anessa (60ml)");
    expect(matchedProductName({ product_name: null, variant_label: null })).toBeNull();
  });

  it("dòng đủ dữ liệu không có lý do thiếu", () => {
    expect(lineNote(base, full, tVi)).toBeNull();
  });

  it("liệt kê lý do thiếu bằng tiếng Việt", () => {
    const row = { ...base, variant_id: null, price_status: "QUOTED", unit_cost_jpy: null, unit_shipping_vnd: null, is_complete: false };
    expect(missingReasons(row, { canViewCost: true }, tVi)).toEqual([
      "Chưa khớp sản phẩm",
      "Chờ khách xác nhận giá",
      "Thiếu giá vốn",
      "Thiếu cước thực tế",
    ]);
  });

  it("không báo thiếu chi phí khi người xem không có quyền xem giá vốn", () => {
    const row = { ...base, unit_cost_jpy: null, unit_shipping_vnd: null, unit_packing_vnd: null, is_complete: false };
    expect(missingReasons(row, { canViewCost: false }, tVi)).toEqual([]);
  });

  it("giá bị ẩn (thiếu finance.view_price) không bị báo nhầm là Chưa báo giá", () => {
    const hidden = { ...base, unit_price_vnd: null, revenue_vnd: null };
    expect(missingReasons(hidden, { canViewCost: true }, tVi)).toEqual([]);
    expect(missingReasons({ ...hidden, price_status: "NOT_PRICED" }, { canViewCost: true }, tVi)).toEqual(["Chưa báo giá"]);
  });

  it("dòng needs_review có tiền tố XÁC NHẬN để Excel tô nền", () => {
    const note = lineNote({ ...base, needs_review: true, review_reason: "Khách nói loại khác", note: "ghi chú" }, full, tVi);
    expect(note).toBe("XÁC NHẬN: Khách nói loại khác; ghi chú");
  });

  it("bản tiếng Anh dùng tiền tố và lý do tiếng Anh", () => {
    expect(lineNote({ ...base, needs_review: true, review_reason: null }, full, tEn)).toBe("NEEDS REVIEW: needs checking");
    expect(missingReasons({ ...base, variant_id: null }, { canViewCost: true }, tEn)).toEqual(["Product not matched"]);
  });

  it("toBatchReportInput: bỏ dòng huỷ, gộp chi phí khác vào đóng gói", () => {
    const out = toBatchReportInput({
      batch,
      summary,
      items: [base, { ...base, id: "2", status: "CANCELLED" }],
      viewer: full,
      t: tVi,
    });
    expect(out.lines).toHaveLength(1);
    expect(out.lines[0].unitPackingVnd).toBe(6000);
    expect(out.lines[0].unitCostVnd).toBe(336600);
    expect(out.batch.label).toBe("Đợt 1");
    expect(out.summary.profitVnd).toBe(274800);
  });

  it("ẩn chi phí và LN khi thiếu quyền", () => {
    const out = toBatchReportInput({
      batch: { ...batch, name: null },
      summary,
      items: [base],
      viewer: { canViewCost: false, canViewProfit: false },
      t: tVi,
    });
    const l = out.lines[0];
    expect(l.unitCostVnd).toBeNull();
    expect(l.totalCostVnd).toBeNull();
    expect(l.grossProfitVnd).toBeNull();
    expect(l.margin).toBeNull();
    expect(out.summary.costVnd).toBeNull();
    expect(out.summary.profitVnd).toBeNull();
    expect(out.batch.label).toBe("BT-1");
  });
});

describe("isReportLine", () => {
  it("bỏ dòng đã huỷ và dòng đã chuyển khách", () => {
    expect(isReportLine({ status: "PACKED" })).toBe(true);
    expect(isReportLine({ status: "CANCELLED" })).toBe(false);
    expect(isReportLine({ status: "TRANSFERRED" })).toBe(false);
  });
});
