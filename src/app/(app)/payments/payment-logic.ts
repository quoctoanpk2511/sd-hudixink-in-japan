import { PAYMENT_KINDS, PAYMENT_METHODS } from "@/lib/schemas/payment";

export type PaymentKind = (typeof PAYMENT_KINDS)[number];
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const KIND_LABEL: Record<PaymentKind, string> = {
  deposit: "Cọc",
  payment: "Thanh toán",
  refund: "Hoàn tiền",
};

export const METHOD_LABEL: Record<PaymentMethod, string> = {
  cash: "Tiền mặt",
  bank_transfer: "Chuyển khoản",
  momo: "MoMo",
  other: "Khác",
};

export function kindLabel(kind: string): string {
  return KIND_LABEL[kind as PaymentKind] ?? kind;
}

export function methodLabel(method: string): string {
  return METHOD_LABEL[method as PaymentMethod] ?? method;
}

/** Đơn OPEN của khách, dùng để phân bổ thanh toán. */
export type AllocatableOrder = {
  id: string;
  soNumber: string;
  orderDate: string;
  /** null khi người xem thiếu finance.view_price (DB ẩn giá bán): coi như chưa biết, không phải 0. */
  quotedTotalVnd: number | null;
  depositRequiredVnd: number | null;
  depositReceivedVnd: number;
};

export type Allocation = { salesOrderId: string; amountVnd: number };

/** Số cọc còn thiếu của đơn (>= 0). */
export function depositShortfall(o: Pick<AllocatableOrder, "depositRequiredVnd" | "depositReceivedVnd">): number {
  if (o.depositRequiredVnd == null) return 0;
  return Math.max(0, o.depositRequiredVnd - o.depositReceivedVnd);
}

/** Đơn đang "Chờ cọc": cọc yêu cầu > đã nhận. */
export function isAwaitingDeposit(o: Pick<AllocatableOrder, "depositRequiredVnd" | "depositReceivedVnd">): boolean {
  return o.depositRequiredVnd != null && o.depositRequiredVnd > o.depositReceivedVnd;
}

/** Số tiền còn có thể thu của đơn theo loại thanh toán. */
function need(o: AllocatableOrder, kind: PaymentKind): number {
  if (kind === "deposit") return depositShortfall(o);
  if (o.quotedTotalVnd == null) return 0;
  return Math.max(0, o.quotedTotalVnd - o.depositReceivedVnd);
}

/**
 * Phân bổ mặc định:
 * - Có đơn được chọn: dồn toàn bộ số tiền cho đơn đó.
 * - Không có: chỉ một đơn thì dồn cho đơn đó; nhiều đơn thì lần lượt theo đơn cũ nhất,
 *   mỗi đơn tối đa phần còn thiếu (cọc còn thiếu / tổng báo giá trừ đã nhận). Phần dư để chưa phân bổ.
 */
export function defaultAllocations(
  amountVnd: number,
  orders: AllocatableOrder[],
  kind: PaymentKind,
  preferredOrderId?: string | null,
): Allocation[] {
  const amount = Math.floor(amountVnd);
  if (!Number.isFinite(amount) || amount <= 0 || orders.length === 0) return [];

  const preferred = preferredOrderId ? orders.find((o) => o.id === preferredOrderId) : undefined;
  if (preferred) return [{ salesOrderId: preferred.id, amountVnd: amount }];
  if (orders.length === 1) return [{ salesOrderId: orders[0].id, amountVnd: amount }];
  if (kind === "refund") return [];

  const sorted = [...orders].sort(
    (a, b) => a.orderDate.localeCompare(b.orderDate) || a.soNumber.localeCompare(b.soNumber),
  );
  const out: Allocation[] = [];
  let left = amount;
  for (const o of sorted) {
    if (left <= 0) break;
    const take = Math.min(left, need(o, kind));
    if (take > 0) {
      out.push({ salesOrderId: o.id, amountVnd: take });
      left -= take;
    }
  }
  return out;
}

export function sumAllocations(allocs: readonly Allocation[]): number {
  return allocs.reduce((s, a) => s + a.amountVnd, 0);
}

/** Trả thông báo lỗi tiếng Việt, hoặc null nếu hợp lệ (tổng phân bổ <= số tiền). */
export function validateAllocations(amountVnd: number, allocs: readonly Allocation[]): string | null {
  if (allocs.some((a) => !Number.isInteger(a.amountVnd) || a.amountVnd < 0)) {
    return "Số tiền phân bổ phải là số nguyên không âm";
  }
  if (new Set(allocs.map((a) => a.salesOrderId)).size !== allocs.length) {
    return "Một đơn chỉ được phân bổ một lần";
  }
  if (sumAllocations(allocs) > amountVnd) return "Tổng phân bổ vượt quá số tiền thanh toán";
  return null;
}

/** Bỏ dòng phân bổ bằng 0. */
export function compactAllocations(allocs: readonly Allocation[]): Allocation[] {
  return allocs.filter((a) => a.amountVnd > 0);
}

/** Giá trị `datetime-local` (yyyy-MM-ddTHH:mm) -> ISO có múi giờ; không hợp lệ -> null. */
export function localDateTimeToIso(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** Map FormData -> object thô cho recordPaymentSchema (chưa validate). */
export function recordPaymentFormToInput(fd: FormData): Record<string, unknown> {
  const str = (k: string) => {
    const v = fd.get(k);
    return typeof v === "string" ? v : "";
  };
  let allocations: unknown = [];
  const raw = str("allocations").trim();
  if (raw) {
    try {
      allocations = JSON.parse(raw);
    } catch {
      allocations = "invalid";
    }
  }
  const paidAtRaw = str("paidAt").trim();
  return {
    customerId: str("customerId"),
    amountVnd: str("amountVnd"),
    kind: str("kind") || undefined,
    method: str("method") || undefined,
    paidAt: paidAtRaw ? (localDateTimeToIso(paidAtRaw) ?? paidAtRaw) : new Date().toISOString(),
    reference: str("reference"),
    note: str("note"),
    allocations: Array.isArray(allocations) ? allocations : [],
  };
}
