export const GROUP_LABEL: Record<string, string> = {
  retail: "Khách lẻ",
  wholesale: "Khách sỉ",
  family: "Người thân",
};

export const ORDER_STATUS_LABEL: Record<string, string> = {
  OPEN: "Đang mở",
  COMPLETED: "Hoàn tất",
  CANCELLED: "Đã huỷ",
};

export const ORDER_STATUS_TONE: Record<string, "neutral" | "ai" | "shu" | "matcha" | "yamabuki"> = {
  OPEN: "ai",
  COMPLETED: "matcha",
  CANCELLED: "neutral",
};
