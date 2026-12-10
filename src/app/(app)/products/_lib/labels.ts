/** Các hạn chế vận chuyển; nhãn hiển thị: t(`masterData.product.restriction.${code}`). */
export const RESTRICTIONS = ["liquid", "aerosol", "battery", "medicine"] as const;
export type Restriction = (typeof RESTRICTIONS)[number];

export function isRestriction(value: string): value is Restriction {
  return (RESTRICTIONS as readonly string[]).includes(value);
}
