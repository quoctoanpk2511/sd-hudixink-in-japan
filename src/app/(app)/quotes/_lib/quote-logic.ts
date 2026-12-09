/**
 * Logic thuần cho module Báo giá (không phụ thuộc next / supabase) để test bằng Vitest.
 */
import { buildQuoteMessage } from "@/lib/quote-text";

export type OrderRef = {
  salesOrderId: string;
  soNumber: string;
  customerId: string;
  customerName: string;
};

export type OrderGroup<T> = { salesOrderId: string; soNumber: string; lines: T[] };
export type CustomerGroup<T> = { customerId: string; customerName: string; orders: OrderGroup<T>[] };

/** Gom dòng theo khách rồi theo đơn; giữ thứ tự xuất hiện đầu tiên của dữ liệu đầu vào. */
export function groupByCustomerOrder<T extends OrderRef>(rows: readonly T[]): CustomerGroup<T>[] {
  const customers = new Map<string, CustomerGroup<T>>();
  for (const row of rows) {
    let customer = customers.get(row.customerId);
    if (!customer) {
      customer = { customerId: row.customerId, customerName: row.customerName, orders: [] };
      customers.set(row.customerId, customer);
    }
    let order = customer.orders.find((o) => o.salesOrderId === row.salesOrderId);
    if (!order) {
      order = { salesOrderId: row.salesOrderId, soNumber: row.soNumber, lines: [] };
      customer.orders.push(order);
    }
    order.lines.push(row);
  }
  return [...customers.values()];
}

/** Tên hiển thị của dòng: "Sản phẩm — biến thể"; biến thể mặc định thì bỏ; thiếu tên thì dùng lời khách. */
export function lineDisplayName(
  productName: string | null | undefined,
  variantLabel: string | null | undefined,
  requestedText: string,
): string {
  const name = productName?.trim();
  if (!name) return requestedText;
  const variant = variantLabel?.trim();
  return variant && variant !== "Mặc định" ? `${name} ${variant}` : name;
}

export type PriceFloorInput = {
  unitCostVnd: number | null;
  estShipping: number | null;
  estPacking: number | null;
};

/**
 * Giá sàn = giá vốn + cước ước tính + đóng gói ước tính (VND / đơn vị).
 * null khi không có giá vốn (thiếu quyền xem hoặc chưa có) - không ước lượng.
 */
export function priceFloor(i: PriceFloorInput): number | null {
  if (i.unitCostVnd == null) return null;
  return i.unitCostVnd + (i.estShipping ?? 0) + (i.estPacking ?? 0);
}

/** Cảnh báo (không chặn) khi giá bán thấp hơn giá sàn. */
export function isBelowFloor(price: number | null | undefined, floor: number | null): boolean {
  return price != null && floor != null && price < floor;
}

/** Lãi gộp tạm tính / đơn vị so với giá sàn (âm = lỗ). */
export function marginOverFloor(price: number, floor: number): number {
  return price - floor;
}

// ---------------------------------------------------------------- FormData

export type QuoteFormParse = { items: { orderItemId: string; unitPriceVnd: unknown }[] };

/**
 * Báo giá: `intent` = "line:<id>" -> chỉ dòng đó; còn lại -> mọi `ids` đã tick.
 * Giá lấy từ `price:<id>` (chuỗi số thuần, MoneyInput gửi như vậy). Thiếu giá -> undefined để zod báo lỗi.
 */
export function parseQuoteForm(fd: FormData): QuoteFormParse {
  const intent = String(fd.get("intent") ?? "");
  const only = intent.startsWith("line:") ? intent.slice(5) : null;
  const ids = only ? [only] : fd.getAll("ids").map(String);
  return {
    items: ids.map((id) => {
      const raw = fd.get(`price:${id}`);
      return { orderItemId: id, unitPriceVnd: typeof raw === "string" && raw !== "" ? raw : undefined };
    }),
  };
}

export type RespondFormParse = { itemIds: string[]; accepted: boolean; note: string } | null;

/**
 * Phản hồi báo giá: `intent` = "accept" | "reject" (cả đơn: các `ids` đã tick)
 * hoặc "accept:<id>" | "reject:<id>" (một dòng). Không hợp lệ -> null.
 */
export function parseRespondForm(fd: FormData): RespondFormParse {
  const intent = String(fd.get("intent") ?? "");
  const [verb, lineId] = intent.split(":") as [string, string | undefined];
  if (verb !== "accept" && verb !== "reject") return null;
  const itemIds = lineId ? [lineId] : fd.getAll("ids").map(String);
  return { itemIds, accepted: verb === "accept", note: String(fd.get("note") ?? "") };
}

// ---------------------------------------------------------------- message

export type PricedLine = { name: string; qty: number; unitPrice: number | null };

/** Nội dung báo giá để sao chép; bỏ dòng chưa có giá. Rỗng nếu không còn dòng nào. */
export function buildOrderQuoteText(customerName: string, soNumber: string, lines: readonly PricedLine[]): string {
  const priced = lines
    .filter((l): l is PricedLine & { unitPrice: number } => l.unitPrice != null)
    .map((l) => ({ name: l.name, qty: l.qty, unitPriceVnd: l.unitPrice }));
  if (priced.length === 0) return "";
  return buildQuoteMessage({ customerName, soNumber, lines: priced });
}

type WaitingTree = { orders: { lines: readonly { daysWaiting: number }[] }[] };

function oldest(lines: readonly { daysWaiting: number }[]): number {
  return lines.reduce((m, l) => Math.max(m, l.daysWaiting), 0);
}

/**
 * Tab "Chờ khách phản hồi": báo giá lâu nhất lên trước (theo khách, rồi theo đơn).
 * Báo giá không có hạn và không tự nhắc; số ngày chỉ để admin theo dõi. Sắp xếp tại chỗ, ổn định.
 */
export function sortWaitingOldestFirst<C extends WaitingTree>(customers: C[]): C[] {
  for (const c of customers) c.orders.sort((a, b) => oldest(b.lines) - oldest(a.lines));
  customers.sort(
    (a, b) => Math.max(0, ...b.orders.map((o) => oldest(o.lines))) - Math.max(0, ...a.orders.map((o) => oldest(o.lines))),
  );
  return customers;
}
