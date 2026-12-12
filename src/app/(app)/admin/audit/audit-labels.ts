import { adminVi } from "@/i18n/messages/admin";
import { enumsVi } from "@/i18n/messages/enums";
import type { Messages } from "@/i18n/messages";
import type { Translator } from "@/i18n/translate";
import type { AuditTable } from "./audit-logic";

/** Nhãn trường dữ liệu; trường lạ giữ nguyên tên cột. */
export function fieldLabel(field: string, t: Translator<Messages>): string {
  return field in adminVi.audit.field ? t(`admin.audit.field.${field as keyof typeof adminVi.audit.field}`) : field;
}

type EnumName = keyof typeof enumsVi;

const STATUS: Partial<Record<AuditTable, EnumName>> = {
  quotations: "quotationStatus",
  sales_orders: "orderStatus",
  purchases: "purchaseStatus",
  batches: "batchStatus",
  payments: "paymentStatus",
};
const BY_FIELD: Record<string, EnumName> = {
  kind: "paymentKind",
  method: "paymentMethod",
  channel: "channel",
  transport_mode: "transportMode",
  weight_basis: "weightBasis",
  allocation_method: "allocationMethod",
};

/** Nhãn mã trạng thái / phương thức…; không phải mã thì trả null. */
export function enumLabel(table: AuditTable, field: string, value: string, t: Translator<Messages>): string | null {
  const name = field === "status" ? STATUS[table] : BY_FIELD[field];
  if (!name || !(value in enumsVi[name])) return null;
  return t(`enums.${name}.${value}` as Parameters<Translator<Messages>>[0]);
}
