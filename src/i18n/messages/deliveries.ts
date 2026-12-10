import type { MessageTree } from "../translate";

/** Từ điển module "deliveries" (Giao hàng). */
export const deliveriesVi = {
  description: "Hàng đã về Việt Nam: giao cho khách rồi đánh dấu đã giao.",
  tabPending: "Chờ giao",
  tabDone: "Đã giao",
  hint: "Chọn các mục đã giao, bấm “Đổi trạng thái” rồi chọn “Đã giao”. Khách phải đồng ý giá trước.",
  collect: "Xem công nợ",
  emptyTitle: "Không có hàng chờ giao",
  emptyBody: "Mục hàng xuất hiện ở đây khi chuyến hàng đã về Việt Nam.",
  emptyDoneTitle: "Chưa giao mục nào",
  emptyDoneBody: "Các mục đã giao cho khách sẽ nằm ở đây.",
};

export const deliveriesEn: MessageTree<typeof deliveriesVi> = {
  description: "Goods that have arrived in Vietnam: hand them to the customer, then mark them as delivered.",
  tabPending: "To deliver",
  tabDone: "Delivered",
  hint: "Select the delivered items, choose “Change status”, then “Delivered”. The customer must accept the price first.",
  collect: "View receivables",
  emptyTitle: "Nothing to deliver",
  emptyBody: "Items appear here once their shipment has arrived in Vietnam.",
  emptyDoneTitle: "No items delivered yet",
  emptyDoneBody: "Items handed to customers are listed here.",
};
