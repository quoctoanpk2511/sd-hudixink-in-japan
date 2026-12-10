/** Loại nhà cung cấp; nhãn hiển thị: t(`enums.vendorType.${code}`). */
export const VENDOR_TYPES = ["store", "online"] as const;
export type VendorType = (typeof VENDOR_TYPES)[number];

export function isVendorType(value: string): value is VendorType {
  return (VENDOR_TYPES as readonly string[]).includes(value);
}
