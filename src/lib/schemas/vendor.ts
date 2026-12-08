import { z } from "zod";
import { checkbox, optionalText, requiredText } from "./common";

export const vendorSchema = z.object({
  name: requiredText("tên người bán", 200),
  type: z.enum(["store", "online"], { error: "Loại người bán không hợp lệ" }).default("store"),
  url: optionalText(1000),
  address: optionalText(500),
  taxFree: checkbox.default(false),
  note: optionalText(),
  isActive: checkbox.default(true),
});
export type VendorInput = z.infer<typeof vendorSchema>;
