import type { OrderRef } from "./quote-logic";

/** Dòng trong tab "Chờ báo giá" (serializable, truyền từ server xuống client). */
export type QueueLine = OrderRef & {
  id: string;
  lineNo: number;
  name: string;
  qty: number;
  /** null nếu thiếu quyền finance.view_cost. */
  unitCostVnd: number | null;
  estShipping: number | null;
  estPacking: number | null;
  suggested: number | null;
  /** Giá đã báo trước đó (dòng bị khách từ chối). */
  previousPrice: number | null;
  rejected: boolean;
  daysSincePurchase: number | null;
};

/** Dòng trong tab "Chờ khách phản hồi". */
export type WaitingLine = OrderRef & {
  id: string;
  lineNo: number;
  name: string;
  qty: number;
  unitPrice: number | null;
  /** Số ngày kể từ ngày báo giá, chỉ để theo dõi (báo giá không có hạn, không tự nhắc). */
  daysWaiting: number;
};

/** Một đơn trong tab "Chờ khách phản hồi", kèm nội dung báo giá dựng sẵn ở server. */
export type WaitingOrder = {
  salesOrderId: string;
  soNumber: string;
  lines: WaitingLine[];
  messageText: string;
};

export type WaitingCustomer = { customerId: string; customerName: string; orders: WaitingOrder[] };
