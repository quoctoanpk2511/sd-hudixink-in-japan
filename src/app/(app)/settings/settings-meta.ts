import type { Messages } from "@/i18n/messages";
import type { Translator } from "@/i18n/translate";
import { formatVND } from "@/lib/format";

const SETTING_KEYS = [
  "fx_rate_jpy_vnd",
  "default_markup_pct",
  "markup_pct_retail",
  "markup_pct_wholesale",
  "markup_pct_family",
  "price_rounding_vnd",
  "default_packing_per_unit_vnd",
  "default_deposit_pct",
  "default_carrier_id",
  "default_weight_basis",
  "default_volumetric_divisor",
  "default_allocation_method",
  "quote_reminder_days",
  "email_enabled",
  "purchase_currency",
] as const;
type SettingKey = (typeof SETTING_KEYS)[number];

/** Nhãn theo ngôn ngữ của các khoá app_settings; khoá lạ giữ nguyên. */
export function settingLabel(key: string, t: Translator<Messages>): string {
  return (SETTING_KEYS as readonly string[]).includes(key) ? t(`settings.key.${key as SettingKey}`) : key;
}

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
  t: Translator<Messages>,
  carrierNames: ReadonlyMap<string, string> = new Map(),
): string {
  if (value === null || value === undefined) return "—";
  const n = jsonNumber(value);
  switch (key) {
    case "fx_rate_jpy_vnd":
      return n == null ? "—" : `1 ¥ = ${String(n).replace(".", ",")} ₫`;
    case "markup_pct_retail":
    case "markup_pct_wholesale":
    case "markup_pct_family":
      return n == null ? t("settings.markup.unset") : `${String(n).replace(".", ",")}%`;
    case "default_markup_pct":
    case "default_deposit_pct":
      return n == null ? "—" : `${String(n).replace(".", ",")}%`;
    case "price_rounding_vnd":
    case "default_packing_per_unit_vnd":
      return n == null ? "—" : formatVND(n);
    case "default_volumetric_divisor":
      return n == null ? "—" : String(n);
    case "quote_reminder_days":
      return n == null ? "—" : t("settings.value.days", { n });
    case "default_carrier_id": {
      const id = jsonString(value);
      return id ? (carrierNames.get(id) ?? t("settings.value.carrierDeleted")) : t("settings.value.notSelected");
    }
    case "default_weight_basis":
      return value === "actual"
        ? t("settings.defaults.weightActual")
        : value === "volumetric"
          ? t("settings.defaults.weightVolumetric")
          : value === "max"
            ? t("settings.defaults.weightMax")
            : String(value);
    case "default_allocation_method":
      return value === "by_weight"
        ? t("settings.defaults.allocByWeight")
        : value === "by_qty"
          ? t("settings.defaults.allocByQty")
          : value === "manual"
            ? t("settings.defaults.allocManual")
            : String(value);
    case "purchase_currency":
      return value === "JPY" ? t("settings.costCurrency.optionJpy") : t("settings.costCurrency.optionVnd");
    case "email_enabled":
      return value === true ? t("settings.email.on") : t("settings.email.off");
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
