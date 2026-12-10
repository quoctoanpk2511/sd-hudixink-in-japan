/**
 * Tính toán tài chính thuần (không phụ thuộc next/supabase). Tiền tệ: VND, số nguyên.
 * Phần trăm được quy về basis point (số nguyên) để tránh sai số dấu phẩy động.
 */

export const DEFAULT_FX_RATE = 170;
export const DEFAULT_MARKUP_PERCENT = 20;
export const DEFAULT_ROUNDING = 5000;
export const DEFAULT_PACKING_VND = 10000;

/**
 * Chi phí VND / đơn vị = round(unit_cost_jpy × fx_rate), làm tròn half-up về VND nguyên
 * CHO TỪNG ĐƠN VỊ (khớp view SQL), rồi mới nhân với qty. Giá gợi ý cũng dùng giá trị đã làm tròn này.
 */
export function costVndPerUnit(unitCostJpy: number, fxRate: number): number {
  // Số nguyên hoá: tỷ giá tối đa 4 chữ số thập phân, đơn giá JPY tối đa 2; half-up bằng BigInt.
  const num = BigInt(Math.round(unitCostJpy * 100)) * BigInt(Math.round(fxRate * 10000));
  const den = BigInt(1_000_000);
  const two = BigInt(2);
  return Number((two * num + den) / (two * den));
}

/** Làm tròn 4 chữ số thập phân như SQL round(x, 4). */
function round4(x: number): number {
  return Math.round(x * 10000) / 10000;
}

/** Chia nguyên, làm tròn lên (n, d nguyên dương; không dùng float cho bội số chính xác). */
function ceilDiv(n: number, d: number): number {
  const q = Math.floor(n / d);
  return n - q * d > 0 ? q + 1 : q;
}

/** Markup áp dụng: customer -> nhóm khách -> product -> default (giá trị không-null đầu tiên). */
export function resolveMarkup(
  customerMarkup: number | null | undefined,
  groupMarkup: number | null | undefined,
  productMarkup: number | null | undefined,
  defaultMarkup: number = DEFAULT_MARKUP_PERCENT,
): number {
  return customerMarkup ?? groupMarkup ?? productMarkup ?? defaultMarkup;
}

export type SuggestedPriceInput = {
  unitCostJpy: number;
  fxRate?: number;
  estShipping?: number;
  estPacking?: number;
  markupPercent?: number;
  rounding?: number;
};

/** Giá gợi ý = ceil((cost + ship + pack) × (1 + markup%) / rounding) × rounding. */
export function suggestedPrice(input: SuggestedPriceInput): number {
  const fx = input.fxRate ?? DEFAULT_FX_RATE;
  const rounding = input.rounding ?? DEFAULT_ROUNDING;
  const markup = input.markupPercent ?? DEFAULT_MARKUP_PERCENT;
  const base =
    costVndPerUnit(input.unitCostJpy, fx) +
    Math.round(input.estShipping ?? 0) +
    Math.round(input.estPacking ?? DEFAULT_PACKING_VND);
  const bp = Math.round(markup * 100); // basis points
  const scaled = base * (10000 + bp);
  return ceilDiv(scaled, 10000 * rounding) * rounding;
}

// ---------------------------------------------------------------- line

/** Trạng thái giá của dòng: NOT_PRICED | QUOTED | ACCEPTED | REJECTED. */
export type PriceStatus = "NOT_PRICED" | "QUOTED" | "ACCEPTED" | "REJECTED" | (string & {});
/** Trạng thái dòng hàng: WISHLIST ... COMPLETED, CANCELLED, RETURNED. */
export type ItemStatus = string;

export type LineInput = {
  qty: number;
  unitPrice: number | null;
  unitCostJpy: number | null;
  fxRate: number | null;
  unitShipping: number | null;
  unitPacking: number | null;
  /** Chi phí khác / đơn vị; null/undefined -> 0, không ảnh hưởng isComplete. */
  unitOther?: number | null;
  priceStatus: PriceStatus;
  status: ItemStatus;
};

export type LineFinancials = {
  /** qty × giá, mọi priceStatus (null nếu chưa có giá). */
  lineAmount: number | null;
  /** Chỉ khi ACCEPTED và status không CANCELLED/RETURNED. */
  revenue: number | null;
  totalCost: number | null;
  /** Chỉ khi isComplete. */
  grossProfit: number | null;
  /** Tỷ lệ 0..1 (làm tròn 4 chữ số). null nếu chưa đủ dữ liệu hoặc doanh thu = 0. */
  margin: number | null;
  isComplete: boolean;
};

const isInactive = (status: ItemStatus) => status === "CANCELLED" || status === "RETURNED" || status === "TRANSFERRED";

/** Khớp view v_order_item_financials.is_complete. */
export function isLineComplete(l: LineInput): boolean {
  return (
    l.priceStatus === "ACCEPTED" &&
    !isInactive(l.status) &&
    l.unitPrice != null &&
    l.unitCostJpy != null &&
    l.fxRate != null &&
    l.unitShipping != null &&
    l.unitPacking != null
  );
}

/** Khớp view v_order_item_financials. Thiếu dữ liệu -> null, tuyệt đối không ước lượng. */
export function lineFinancials(l: LineInput): LineFinancials {
  const lineAmount = l.unitPrice == null ? null : l.qty * l.unitPrice;
  const revenue = l.priceStatus === "ACCEPTED" && !isInactive(l.status) ? lineAmount : null;
  const isComplete = isLineComplete(l);
  let totalCost: number | null = null;
  if (
    l.unitCostJpy != null &&
    l.fxRate != null &&
    l.unitShipping != null &&
    l.unitPacking != null
  ) {
    totalCost =
      l.qty *
      (costVndPerUnit(l.unitCostJpy, l.fxRate) +
        l.unitShipping +
        l.unitPacking +
        (l.unitOther ?? 0));
  }
  const grossProfit =
    isComplete && revenue != null && totalCost != null ? revenue - totalCost : null;
  const margin = grossProfit != null && revenue ? round4(grossProfit / revenue) : null;
  return { lineAmount, revenue, totalCost, grossProfit, margin, isComplete };
}

// ---------------------------------------------------------------- batch

export type BatchLineInput = LineInput & { needsReview?: boolean };

export type BatchSummary = {
  revenue: number;
  expectedRevenue: number;
  cost: number;
  profit: number;
  margin: number | null;
  needsReviewCount: number;
};

/** Bỏ qua dòng status CANCELLED / TRANSFERRED hoặc priceStatus REJECTED. margin = profit / revenue của dòng đủ dữ liệu. */
export function batchSummary(lines: readonly BatchLineInput[]): BatchSummary {
  let revenue = 0;
  let expectedRevenue = 0;
  let cost = 0;
  let profit = 0;
  let completeRevenue = 0;
  let needsReviewCount = 0;
  for (const l of lines) {
    if (l.status === "CANCELLED" || l.status === "TRANSFERRED" || l.priceStatus === "REJECTED") continue;
    const f = lineFinancials(l);
    revenue += f.revenue ?? 0;
    if (l.priceStatus === "QUOTED" && !isInactive(l.status)) expectedRevenue += f.lineAmount ?? 0;
    if (f.isComplete) {
      cost += f.totalCost ?? 0;
      profit += f.grossProfit ?? 0;
      completeRevenue += f.revenue ?? 0;
    }
    if (l.needsReview || !f.isComplete) needsReviewCount += 1;
  }
  return {
    revenue,
    expectedRevenue,
    cost,
    profit,
    margin: completeRevenue > 0 ? round4(profit / completeRevenue) : null,
    needsReviewCount,
  };
}

// ---------------------------------------------------------------- shipping

export type Parcel = { weightKg: number; lengthCm?: number; widthCm?: number; heightCm?: number };
export type WeightBasis = "actual" | "volumetric" | "max";

export function volumetricWeightKg(parcels: readonly Parcel[], divisor: number): number {
  if (divisor <= 0) throw new Error("divisor must be > 0");
  return parcels.reduce(
    (s, p) => s + ((p.lengthCm ?? 0) * (p.widthCm ?? 0) * (p.heightCm ?? 0)) / divisor,
    0,
  );
}

export function chargeableWeightKg(
  parcels: readonly Parcel[],
  basis: WeightBasis,
  divisor = 6000,
): number {
  const actual = parcels.reduce((s, p) => s + p.weightKg, 0);
  if (basis === "actual") return actual;
  const vol = volumetricWeightKg(parcels, divisor);
  return basis === "volumetric" ? vol : Math.max(actual, vol);
}

/** fee = max(weight × rate, minFee), làm tròn VND nguyên. */
export function shippingFee(weightKg: number, ratePerKg: number, minFee?: number | null): number {
  const fee = Math.round(weightKg * ratePerKg);
  return minFee != null ? Math.max(fee, minFee) : fee;
}

export type AllocationLine = { qty: number; unitWeightKg?: number | null };
export type AllocationBasis = "by_weight" | "by_qty";

/**
 * Phân bổ `total` (VND nguyên) cho các dòng theo trọng số, tổng các phần luôn đúng bằng `total`
 * (phương pháp phần dư lớn nhất; hoà thì ưu tiên dòng đứng trước).
 * by_weight: dòng thiếu cân nặng -> trả về null (không ước lượng). Tổng trọng số = 0 -> null.
 */
export function allocateCost(
  total: number,
  lines: readonly AllocationLine[],
  basis: AllocationBasis,
): number[] | null {
  if (!Number.isInteger(total)) throw new Error("total must be an integer VND amount");
  if (lines.length === 0) return [];
  // Trọng số nguyên (khớp SQL allocate_amounts): by_qty = qty × 100; by_weight = gram × qty × 100.
  // Mọi phép so sánh phần dư dùng BigInt, không dùng float, nên các ca hoà luôn ưu tiên dòng trước.
  let weights: bigint[];
  if (basis === "by_qty") {
    weights = lines.map((l) => BigInt(Math.round(l.qty * 100)));
  } else {
    if (lines.some((l) => l.unitWeightKg == null)) return null;
    weights = lines.map(
      (l) => BigInt(Math.round((l.unitWeightKg as number) * 1000)) * BigInt(Math.round(l.qty * 100)),
    );
  }
  const sum = weights.reduce((a, b) => a + b, BigInt(0));
  if (sum <= BigInt(0)) return null;
  const sign = total < 0 ? -1 : 1;
  const abs = BigInt(Math.abs(total));
  const parts = weights.map((w) => (abs * w) / sum);
  const rems = weights.map((w) => (abs * w) % sum);
  let remainder = Number(abs - parts.reduce((a, b) => a + b, BigInt(0)));
  const order = rems
    .map((r, i) => ({ i, r }))
    .sort((a, b) => (a.r === b.r ? a.i - b.i : a.r > b.r ? -1 : 1));
  for (let k = 0; remainder > 0 && k < order.length; k++, remainder--) parts[order[k].i] += BigInt(1);
  return parts.map((p) => (p === BigInt(0) ? 0 : Number(p) * sign));
}
