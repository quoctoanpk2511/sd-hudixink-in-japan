import { formatJPY, formatVND } from "@/lib/format";

/** Tiền tệ nhập giá mua (cài đặt `purchase_currency`). VND là mặc định, JPY là phương án dự phòng. */
export type CostCurrency = "VND" | "JPY";

/** jsonb / chuỗi bất kỳ -> CostCurrency; giá trị lạ hoặc thiếu = VND. */
export function parseCostCurrency(v: unknown): CostCurrency {
  return v === "JPY" ? "JPY" : "VND";
}

/** Ký hiệu hiển thị trong nhãn / ô nhập. */
export function costSymbol(currency: CostCurrency): string {
  return currency === "JPY" ? "¥" : "₫";
}

/** 1250000,"VND" -> "1.250.000 ₫"; 1980,"JPY" -> "¥1,980". */
export function formatCost(amount: number | null | undefined, currency: CostCurrency): string {
  return currency === "JPY" ? formatJPY(amount) : formatVND(amount);
}

/** Hệ số nhân ra VND: VND -> 1, JPY -> tỷ giá. Công thức trong finance.ts nhận hệ số này. */
export function costFactor(currency: CostCurrency, fxRate: number): number {
  return currency === "JPY" ? fxRate : 1;
}

/** Bản ghi có tiền tệ riêng thì dùng, không thì dùng chế độ hiện hành. */
export function recordCurrency(recordValue: unknown, fallback: CostCurrency): CostCurrency {
  return recordValue === "JPY" || recordValue === "VND" ? recordValue : fallback;
}

/** Tên ô ẩn trong form nhập giá: tiền tệ người dùng đang thấy. */
export const COST_CURRENCY_FIELD = "costCurrency";

/**
 * Tiền tệ form đã hiển thị (ô ẩn `costCurrency`), gửi kèm RPC (`p_currency`) để DB từ chối
 * khi chế độ vừa bị đổi giữa lúc mở form và lúc lưu. Thiếu / lạ -> undefined (không kiểm).
 */
export function formCostCurrency(fd: FormData): CostCurrency | undefined {
  const v = fd.get(COST_CURRENCY_FIELD);
  return v === "VND" || v === "JPY" ? v : undefined;
}
