import type { MessageTree } from "../translate";

/** Nhãn mã dùng chung nhiều module: t(`enums.batchStatus.${code}`). */
export const enumsVi = {
  transportMode: { CARRIER: "Qua đơn vị vận chuyển", HAND_CARRY: "Xách tay" },
  quotationStatus: {
    DRAFT: "Nháp",
    SENT: "Đã gửi khách",
    CONVERTED: "Đã tạo đơn",
    REJECTED: "Khách từ chối",
    CANCELLED: "Đã huỷ",
  },
  orderStatus: { OPEN: "Đang mở", COMPLETED: "Hoàn tất", CANCELLED: "Đã huỷ" },
  purchaseStatus: { OPEN: "Đang mở", CANCELLED: "Đã huỷ" },
  paymentStatus: { POSTED: "Đã ghi nhận", CANCELLED: "Đã huỷ" },
  batchStatus: {
    COLLECTING: "Đang gom hàng",
    SHIPPED: "Đã gửi đi",
    ARRIVED: "Đã về Việt Nam",
    CLOSED: "Đã đóng sổ",
    CANCELLED: "Đã huỷ",
  },
  paymentKind: { deposit: "Tiền đặt cọc", payment: "Thanh toán", refund: "Hoàn tiền" },
  paymentMethod: { cash: "Tiền mặt", bank_transfer: "Chuyển khoản", momo: "MoMo", other: "Khác" },
  customerGroup: { retail: "Khách lẻ", wholesale: "Khách sỉ", family: "Người nhà" },
  channel: { zalo: "Zalo", facebook: "Facebook", direct: "Trực tiếp", other: "Khác" },
  vendorType: { store: "Cửa hàng", online: "Trực tuyến" },
  weightBasis: { actual: "Cân thực tế", volumetric: "Cân quy đổi (thể tích)", max: "Số lớn hơn trong hai loại" },
  allocationMethod: { by_weight: "Theo khối lượng", by_qty: "Theo số lượng", manual: "Nhập tay từng mục" },
  batchCostKind: { packing: "Chi phí đóng gói", customs: "Hải quan", other: "Chi phí khác" },
};

export const enumsEn: MessageTree<typeof enumsVi> = {
  transportMode: { CARRIER: "Via carrier", HAND_CARRY: "Hand-carried" },
  quotationStatus: {
    DRAFT: "Draft",
    SENT: "Sent",
    CONVERTED: "Converted to order",
    REJECTED: "Rejected",
    CANCELLED: "Cancelled",
  },
  orderStatus: { OPEN: "Open", COMPLETED: "Completed", CANCELLED: "Cancelled" },
  purchaseStatus: { OPEN: "Open", CANCELLED: "Cancelled" },
  paymentStatus: { POSTED: "Posted", CANCELLED: "Cancelled" },
  batchStatus: {
    COLLECTING: "Collecting",
    SHIPPED: "Shipped",
    ARRIVED: "Arrived in Vietnam",
    CLOSED: "Closed",
    CANCELLED: "Cancelled",
  },
  paymentKind: { deposit: "Down payment", payment: "Payment", refund: "Refund" },
  paymentMethod: { cash: "Cash", bank_transfer: "Bank transfer", momo: "MoMo", other: "Other" },
  customerGroup: { retail: "Retail", wholesale: "Wholesale", family: "Friends & family" },
  channel: { zalo: "Zalo", facebook: "Facebook", direct: "In person", other: "Other" },
  vendorType: { store: "Store", online: "Online" },
  weightBasis: { actual: "Actual weight", volumetric: "Volumetric weight", max: "Greater of the two" },
  allocationMethod: { by_weight: "By weight", by_qty: "By quantity", manual: "Manual per item" },
  batchCostKind: { packing: "Packing cost", customs: "Customs", other: "Other cost" },
};
