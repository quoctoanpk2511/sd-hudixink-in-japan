import type { StatusTone } from "@/components/ui/status-badge";

export const BATCH_STATUSES = ["COLLECTING", "SHIPPED", "ARRIVED", "CLOSED", "CANCELLED"] as const;
export type BatchStatus = (typeof BATCH_STATUSES)[number];

export const BATCH_STATUS_LABEL: Record<BatchStatus, string> = {
  COLLECTING: "Đang gom",
  SHIPPED: "Đã gửi",
  ARRIVED: "Đã về",
  CLOSED: "Đã đóng sổ",
  CANCELLED: "Đã huỷ",
};

export const BATCH_STATUS_TONE: Record<BatchStatus, StatusTone> = {
  COLLECTING: "yamabuki",
  SHIPPED: "ai",
  ARRIVED: "matcha",
  CLOSED: "neutral",
  CANCELLED: "neutral",
};

/** Chuyển trạng thái tay được phép (update bảng batches). Đóng sổ đi qua RPC close_batch. */
export const NEXT_BATCH_STATUS: Partial<Record<BatchStatus, { to: "SHIPPED" | "ARRIVED"; label: string }>> = {
  COLLECTING: { to: "SHIPPED", label: "Đánh dấu Đã gửi" },
  SHIPPED: { to: "ARRIVED", label: "Đánh dấu Đã về" },
};

export function isBatchStatus(s: string): s is BatchStatus {
  return (BATCH_STATUSES as readonly string[]).includes(s);
}

export function batchStatusLabel(s: string): string {
  return isBatchStatus(s) ? BATCH_STATUS_LABEL[s] : s;
}

export function batchStatusTone(s: string): StatusTone {
  return isBatchStatus(s) ? BATCH_STATUS_TONE[s] : "neutral";
}

/** Đợt đã đóng sổ / huỷ: chỉ đọc. */
export function isBatchLocked(status: string): boolean {
  return status === "CLOSED" || status === "CANCELLED";
}

export const WEIGHT_BASES = ["actual", "volumetric", "max"] as const;
export type WeightBasisCode = (typeof WEIGHT_BASES)[number];
export const WEIGHT_BASIS_LABEL: Record<WeightBasisCode, string> = {
  actual: "Cân thực tế",
  volumetric: "Cân quy đổi (thể tích)",
  max: "Lớn hơn của hai loại",
};

export const ALLOCATION_METHODS = ["by_weight", "by_qty", "manual"] as const;
export type AllocationMethodCode = (typeof ALLOCATION_METHODS)[number];
export const ALLOCATION_LABEL: Record<AllocationMethodCode, string> = {
  by_weight: "Theo khối lượng",
  by_qty: "Theo số lượng",
  manual: "Nhập tay từng dòng",
};

export const BATCH_COST_KINDS = ["packing", "customs", "other"] as const;
export type BatchCostKind = (typeof BATCH_COST_KINDS)[number];
export const BATCH_COST_LABEL: Record<BatchCostKind, string> = {
  packing: "Đóng gói",
  customs: "Hải quan",
  other: "Chi phí khác",
};

export const RATE_CURRENCIES = ["VND", "JPY"] as const;

/** Cách tính cân cần kích thước thùng (dài/rộng/cao). */
export function parcelNeedsDimensions(basis: string): boolean {
  return basis === "volumetric" || basis === "max";
}

export type ParcelDraft = {
  weightKg: number;
  lengthCm: number | null;
  widthCm: number | null;
  heightCm: number | null;
};

/** Trả thông báo lỗi tiếng Việt nếu thùng thiếu kích thước theo cách tính cân; null nếu hợp lệ. */
export function validateParcelForBasis(p: ParcelDraft, basis: string): string | null {
  if (!parcelNeedsDimensions(basis)) return null;
  if (p.lengthCm == null || p.widthCm == null || p.heightCm == null) {
    return "Cách tính cân của đợt này cần đủ dài, rộng, cao của thùng.";
  }
  return null;
}

/** Cân quy đổi (kg) của một thùng; thiếu kích thước -> 0. */
export function parcelVolumeKg(
  p: { lengthCm: number | null; widthCm: number | null; heightCm: number | null },
  divisor: number,
): number {
  if (divisor <= 0) return 0;
  return ((p.lengthCm ?? 0) * (p.widthCm ?? 0) * (p.heightCm ?? 0)) / divisor;
}

/** "12,5 kg" (dấu phẩy thập phân, tối đa 3 chữ số). */
export function formatKg(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return "—";
  const s = String(Math.round(value * 1000) / 1000).replace(".", ",");
  return `${s} kg`;
}
