import { z } from "zod";
import { checkbox, id, optionalPercent, optionalText, requiredText } from "./common";

export const CUSTOMER_GROUPS = ["retail", "wholesale", "family"] as const;

export const customerSchema = z.object({
  name: requiredText("tên khách hàng", 200),
  phone: optionalText(30),
  zalo: optionalText(100),
  facebook: optionalText(200),
  groupCode: z.enum(CUSTOMER_GROUPS, { error: "Nhóm khách không hợp lệ" }).default("retail"),
  markupPct: optionalPercent("% lãi"),
  note: optionalText(),
  isActive: checkbox.default(true),
});
export type CustomerInput = z.infer<typeof customerSchema>;

export const addressSchema = z.object({
  customerId: id("khách hàng"),
  label: requiredText("nhãn địa chỉ", 100),
  recipient: optionalText(200),
  phone: optionalText(30),
  addressLine: requiredText("địa chỉ", 500),
  isDefault: checkbox.default(false),
});
export type AddressInput = z.infer<typeof addressSchema>;
