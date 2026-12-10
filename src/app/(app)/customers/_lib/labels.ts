/** Nhóm khách; nhãn hiển thị: t(`enums.customerGroup.${code}`). */
export const CUSTOMER_GROUPS = ["retail", "wholesale", "family"] as const;
export type CustomerGroup = (typeof CUSTOMER_GROUPS)[number];

export function isCustomerGroup(value: string): value is CustomerGroup {
  return (CUSTOMER_GROUPS as readonly string[]).includes(value);
}

/** Màu huy hiệu theo trạng thái đơn; nhãn: t(`enums.orderStatus.${code}`). */
export const ORDER_STATUS_TONE: Record<string, "neutral" | "ai" | "shu" | "matcha" | "yamabuki"> = {
  OPEN: "ai",
  COMPLETED: "matcha",
  CANCELLED: "neutral",
};
