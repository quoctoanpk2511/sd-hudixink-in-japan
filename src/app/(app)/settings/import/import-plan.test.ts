import { describe, expect, it } from "vitest";
import { MESSAGES } from "@/i18n/messages";
import { createTranslator } from "@/i18n/translate";
import type { ImportOrderRow, ImportProductRow } from "@/lib/excel/parse-import";
import {
  buildRpcItems,
  chunk,
  classifyProducts,
  findCustomer,
  findVariantExact,
  groupTemplateOrders,
  normKey,
  planLegacy,
  validateUpload,
  type ExistingVariant,
} from "./import-plan";

const product = (over: Partial<ImportProductRow>): ImportProductRow => ({
  row: 2,
  nameVi: "Kem chống nắng",
  nameOrigin: null,
  brand: null,
  categoryCode: "cosmetics",
  uom: "cái",
  variantLabel: "Mặc định",
  weightG: null,
  janCode: null,
  refCostJpy: null,
  aliases: [],
  ...over,
});

const variant = (over: Partial<ExistingVariant>): ExistingVariant => ({
  variantId: "v1",
  productId: "p1",
  productName: "Kem chống nắng",
  label: "Mặc định",
  sku: "MAT000001",
  variantSku: "VAR000001",
  janCode: null,
  ...over,
});

describe("normKey", () => {
  it("bỏ dấu, hạ chữ, gộp khoảng trắng", () => {
    expect(normKey("  Đường  Kem  CHỐNG nắng ")).toBe("duong kem chong nang");
  });
});

describe("validateUpload", () => {
  it("chấp nhận .xlsx hợp lệ", () => expect(validateUpload({ name: "a.XLSX", size: 100 })).toEqual({ ok: true }));
  it("từ chối thiếu file, sai đuôi, quá 5 MB", () => {
    expect(validateUpload(null).ok).toBe(false);
    expect(validateUpload({ name: "a.csv", size: 10 }).ok).toBe(false);
    expect(validateUpload({ name: "a.xlsx", size: 5 * 1024 * 1024 + 1 }).ok).toBe(false);
    expect(validateUpload({ name: "a.xlsx", size: 0 }).ok).toBe(false);
  });
});

describe("classifyProducts", () => {
  const existing = [variant({ janCode: "4901234567894" })];

  it("sản phẩm mới", () => {
    const [r] = classifyProducts([product({ nameVi: "Sữa rửa mặt" })], existing);
    expect(r.status).toBe("new_product");
  });
  it("trùng sản phẩm + biến thể (không phân biệt dấu / hoa thường)", () => {
    const [r] = classifyProducts([product({ nameVi: "kem chong nang" })], existing);
    expect(r.status).toBe("duplicate");
  });
  it("cùng sản phẩm, biến thể mới", () => {
    const [r] = classifyProducts([product({ variantLabel: "50g" })], existing);
    expect(r.status).toBe("new_variant");
  });
  it("trùng JAN", () => {
    const [r] = classifyProducts([product({ nameVi: "Khác", janCode: "4901234567894" })], existing);
    expect(r.status).toBe("duplicate");
  });
  it("trùng trong file; biến thể thứ hai của sản phẩm mới trong file", () => {
    const rows = [
      product({ row: 2, nameVi: "Mới", variantLabel: "A" }),
      product({ row: 3, nameVi: "Mới", variantLabel: "B" }),
      product({ row: 4, nameVi: "Mới", variantLabel: "a" }),
    ];
    expect(classifyProducts(rows, []).map((r) => r.status)).toEqual([
      "new_product",
      "new_variant",
      "duplicate_in_file",
    ]);
  });
});

describe("findCustomer / findVariantExact", () => {
  const customers = [{ id: "c1", code: "C0001", name: "Nguyễn Thị Lan" }];
  it("khớp theo mã hoặc tên không dấu", () => {
    expect(findCustomer(customers, "c0001")?.id).toBe("c1");
    expect(findCustomer(customers, "nguyen thi lan")?.id).toBe("c1");
    expect(findCustomer(customers, "Ai đó")).toBeNull();
  });
  it("khớp biến thể theo SKU hoặc tên", () => {
    const vs = [variant({}), variant({ variantId: "v2", productId: "p2", productName: "Son", sku: "MAT2", variantSku: "VAR2" })];
    expect(findVariantExact(vs, "var2")?.variantId).toBe("v2");
    expect(findVariantExact(vs, "kem chong nang")?.variantId).toBe("v1");
    expect(findVariantExact(vs, "không có")).toBeNull();
  });
});

describe("groupTemplateOrders", () => {
  const row = (over: Partial<ImportOrderRow>): ImportOrderRow => ({
    row: 2,
    customer: "Lan",
    orderDate: "2026-12-01",
    channel: "zalo",
    requestedText: "kem",
    qty: 1,
    matchText: null,
    note: null,
    ...over,
  });
  it("gom theo khách + ngày + kênh", () => {
    const groups = groupTemplateOrders([
      row({ row: 2 }),
      row({ row: 3, customer: "lan" }),
      row({ row: 4, orderDate: "2026-12-02" }),
      row({ row: 5, customer: "Hoa" }),
    ]);
    expect(groups.map((g) => g.lines.length)).toEqual([2, 1, 1]);
  });
});

describe("planLegacy", () => {
  const customers = [{ id: "c1", code: "C0001", name: "Lan" }];
  const lines = [
    { customerName: "Lan", requestedText: "a", qty: 1, matchedProductName: "Kem A", note: null, needsReview: false },
    { customerName: "Hoa", requestedText: "b", qty: 2, matchedProductName: "kem a", note: "XÁC NHẬN lại", needsReview: true },
    { customerName: "hoa", requestedText: "c", qty: 1, matchedProductName: null, note: null, needsReview: false },
  ];
  it("mỗi khách một đơn, khách mới, sản phẩm đối chiếu không lặp", () => {
    const plan = planLegacy(lines, customers);
    expect(plan.groups).toHaveLength(2);
    expect(plan.groups[1].lines).toHaveLength(2);
    expect(plan.customersToCreate).toEqual(["Hoa"]);
    expect(plan.productNames).toEqual(["Kem A"]);
  });
});

describe("buildRpcItems", () => {
  it("gắn variant, ghi chú và danh sách cần xác nhận", () => {
    const { items, reviews } = buildRpcItems(
      [
        { row: 1, requestedText: "a", qty: 1, matchText: "Kem A", note: null, needsReview: false },
        { row: 2, requestedText: "b", qty: 2, matchText: null, note: "XÁC NHẬN màu", needsReview: true },
      ],
      (t) => (t === "Kem A" ? "var-1" : null),
    );
    expect(items).toEqual([
      { requested_text: "a", qty: 1, variant_id: "var-1" },
      { requested_text: "b", qty: 2, note: "XÁC NHẬN màu" },
    ]);
    expect(reviews).toEqual([{ lineNo: 2, reason: "XÁC NHẬN màu" }]);
  });
});

describe("chunk", () => {
  it("chia lô", () => expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]));
});

describe("thông báo theo ngôn ngữ", () => {
  const vi = createTranslator(MESSAGES.vi);
  const en = createTranslator(MESSAGES.en);

  it("validateUpload trả câu lỗi theo t", () => {
    expect(validateUpload(null)).toEqual({ ok: false, error: "Vui lòng chọn file Excel (.xlsx)." });
    expect(validateUpload(null, en)).toEqual({ ok: false, error: "Please choose an Excel file (.xlsx)." });
    expect(validateUpload({ name: "a.csv", size: 1 }, vi)).toEqual({ ok: false, error: "Chỉ nhận file .xlsx." });
  });

  it("classifyProducts: lý do theo ngôn ngữ", () => {
    const rows = [product({ row: 2 }), product({ row: 3 })];
    expect(classifyProducts(rows, [], vi)[1].reason).toBe("Trùng với một dòng phía trên trong file");
    expect(classifyProducts(rows, [], en)[1].reason).toBe("Duplicates an earlier row in the file");
  });
});
