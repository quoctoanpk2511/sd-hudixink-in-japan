import { formatVND } from "@/lib/format";

/** Nhãn tiếng Việt cho các khoá app_settings hiển thị trên trang Cài đặt. */
export const SETTING_LABELS: Record<string, string> = {
  fx_rate_jpy_vnd: "Tỷ giá JPY → VND",
  default_markup_pct: "% lãi mặc định",
  price_rounding_vnd: "Bước làm tròn giá",
  default_packing_per_unit_vnd: "Đóng gói ước tính mỗi sản phẩm",
  default_deposit_pct: "% cọc mặc định",
  default_carrier_id: "Đơn vị vận chuyển mặc định",
  default_weight_basis: "Cách tính cân",
  default_volumetric_divisor: "Hệ số quy đổi thể tích",
  default_allocation_method: "Cách phân bổ chi phí đợt",
  quote_reminder_days: "Nhắc báo giá sau",
};

export const WEIGHT_BASIS_LABEL: Record<string, string> = {
  actual: "Cân thực tế",
  volumetric: "Cân quy đổi thể tích",
  max: "Lớn hơn của hai loại",
};

export const ALLOCATION_LABEL: Record<string, string> = {
  by_weight: "Theo cân nặng",
  by_qty: "Theo số lượng",
  manual: "Nhập tay",
};

/** jsonb -> number | null (chấp nhận số hoặc chuỗi số). */
export function jsonNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value))) return Number(value);
  return null;
}

export function jsonString(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

/** Hiển thị giá trị cài đặt cho lịch sử thay đổi. */
export function formatSettingValue(
  key: string,
  value: unknown,
  carrierNames: ReadonlyMap<string, string> = new Map(),
): string {
  if (value === null || value === undefined) return "—";
  const n = jsonNumber(value);
  switch (key) {
    case "fx_rate_jpy_vnd":
      return n == null ? "—" : `1 ¥ = ${String(n).replace(".", ",")} ₫`;
    case "default_markup_pct":
    case "default_deposit_pct":
      return n == null ? "—" : `${String(n).replace(".", ",")}%`;
    case "price_rounding_vnd":
    case "default_packing_per_unit_vnd":
      return n == null ? "—" : formatVND(n);
    case "default_volumetric_divisor":
      return n == null ? "—" : String(n);
    case "quote_reminder_days":
      return n == null ? "—" : `${n} ngày`;
    case "default_carrier_id": {
      const id = jsonString(value);
      return id ? (carrierNames.get(id) ?? "Đơn vị đã xoá") : "Chưa chọn";
    }
    case "default_weight_basis":
      return WEIGHT_BASIS_LABEL[String(value)] ?? String(value);
    case "default_allocation_method":
      return ALLOCATION_LABEL[String(value)] ?? String(value);
    default:
      return typeof value === "string" ? value : JSON.stringify(value);
  }
}

/** Ngày giờ theo múi giờ Việt Nam: "08/12/2026 14:05". */
export function formatDateTimeVN(value: string | null | undefined): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
}
