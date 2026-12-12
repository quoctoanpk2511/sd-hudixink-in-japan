import type { StatusTone } from "@/components/ui/status-badge";
import type { Messages } from "@/i18n/messages";
import type { MessageKey } from "@/i18n/translate";

export const BATCH_STATUSES = ["COLLECTING", "SHIPPED", "ARRIVED", "CLOSED", "CANCELLED"] as const;
export type BatchStatus = (typeof BATCH_STATUSES)[number];

/** Nhãn tiếng Việt cố định: chỉ còn reports/batches-tab dùng; giao diện mới dùng t(`enums.batchStatus.${code}`). */
export const BATCH_STATUS_TONE: Record<BatchStatus, StatusTone> = {
  COLLECTING: "yamabuki",
  SHIPPED: "ai",
  ARRIVED: "matcha",
  CLOSED: "neutral",
  CANCELLED: "neutral",
};

/** Chuyển trạng thái tay được phép (update bảng batches). Đóng sổ đi qua RPC close_batch. */
export const NEXT_BATCH_STATUS: Partial<Record<BatchStatus, { to: "SHIPPED" | "ARRIVED"; labelKey: MessageKey<Messages> }>> = {
  COLLECTING: { to: "SHIPPED", labelKey: "batches.detail.nextShipped" },
  SHIPPED: { to: "ARRIVED", labelKey: "batches.detail.nextArrived" },
};

export function isBatchStatus(s: string): s is BatchStatus {
  return (BATCH_STATUSES as readonly string[]).includes(s);
}

export function batchStatusTone(s: string): StatusTone {
  return isBatchStatus(s) ? BATCH_STATUS_TONE[s] : "neutral";
}

/** Đợt đã đóng sổ / huỷ: chỉ đọc. */
export function isBatchLocked(status: string): boolean {
  return status === "CLOSED" || status === "CANCELLED";
}

export const TRANSPORT_MODES = ["CARRIER", "HAND_CARRY"] as const;
export type TransportMode = (typeof TRANSPORT_MODES)[number];

export const WEIGHT_BASES = ["actual", "volumetric", "max"] as const;
export type WeightBasisCode = (typeof WEIGHT_BASES)[number];

export const ALLOCATION_METHODS = ["by_weight", "by_qty", "manual"] as const;
export type AllocationMethodCode = (typeof ALLOCATION_METHODS)[number];

export const BATCH_COST_KINDS = ["packing", "customs", "other"] as const;
export type BatchCostKind = (typeof BATCH_COST_KINDS)[number];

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

/** Trả khoá thông báo lỗi (dịch bằng t()) nếu thùng thiếu kích thước theo cách tính cân; null nếu hợp lệ. */
export function validateParcelForBasis(p: ParcelDraft, basis: string): "batches.error.needDimensions" | null {
  if (!parcelNeedsDimensions(basis)) return null;
  if (p.lengthCm == null || p.widthCm == null || p.heightCm == null) {
    return "batches.error.needDimensions";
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
