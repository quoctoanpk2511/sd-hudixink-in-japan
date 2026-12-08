import { formatVND } from "./format";
import { normalizeTransferContent } from "./vietqr";

export type LedgerKind = "delivery" | "deposit" | "payment" | "refund";

export type LedgerEntry = {
  entry_at: string;
  kind: LedgerKind;
  debit_vnd: number;
  credit_vnd: number;
} & Record<string, unknown>;

/**
 * Thứ tự cùng thời điểm: delivery (ghi nợ) trước, rồi deposit/payment/refund (ghi có),
 * để số dư không bị âm giả giữa chừng. Phụ thuộc thứ tự gốc (sort ổn định).
 */
const KIND_ORDER: Record<LedgerKind, number> = { delivery: 0, deposit: 1, payment: 2, refund: 3 };

/** Sắp xếp tăng dần theo entry_at rồi kind, thêm `balanceVnd` luỹ kế (nợ − có). */
export function withRunningBalance<T extends LedgerEntry>(entries: T[]): (T & { balanceVnd: number })[] {
  const sorted = [...entries].sort((a, b) => {
    const d = new Date(a.entry_at).getTime() - new Date(b.entry_at).getTime();
    return d !== 0 ? d : (KIND_ORDER[a.kind] ?? 9) - (KIND_ORDER[b.kind] ?? 9);
  });
  let bal = 0;
  return sorted.map((e) => {
    bal += Number(e.debit_vnd ?? 0) - Number(e.credit_vnd ?? 0);
    return { ...e, balanceVnd: bal };
  });
}

/** prefix + ref, chuẩn hoá: ("HDX","SO-0012") -> "HDX SO0012". */
export function paymentTransferContent(prefix: string, ref: string): string {
  return normalizeTransferContent(`${prefix} ${ref}`);
}

export type ReminderInput = {
  customerName: string;
  balanceVnd: number;
  transferContent?: string | null;
  bank?: { shortName: string; accountNo: string; accountName: string } | null;
  lines?: { label: string; amountVnd: number }[];
};

/** Tin nhắc nợ gửi Zalo (tiếng Việt, VND đầy đủ). Không có bank thì bỏ phần chuyển khoản. */
export function buildReminderText({ customerName, balanceVnd, transferContent, bank, lines }: ReminderInput): string {
  const out: string[] = [
    `Chào ${customerName}, shop xin gửi lại thông tin công nợ của bạn.`,
    `Tổng cần thanh toán: ${formatVND(balanceVnd)}.`,
  ];
  if (lines?.length) {
    out.push("", "Chi tiết:");
    for (const l of lines) out.push(`- ${l.label}: ${formatVND(l.amountVnd)}`);
  }
  if (bank) {
    out.push("", "Thông tin chuyển khoản:", `- Ngân hàng: ${bank.shortName}`, `- Số tài khoản: ${bank.accountNo}`, `- Chủ tài khoản: ${bank.accountName}`);
    out.push(`- Số tiền: ${formatVND(balanceVnd)}`);
    if (transferContent) out.push(`- Nội dung: ${transferContent}`);
  }
  out.push("", "Cảm ơn bạn nhiều ạ!");
  return out.join("\n");
}

/** Số ngày (làm tròn xuống, >= 0) từ khoản nợ cũ nhất; null nếu không có. */
export function agingDays(oldestUnpaidAt: string | Date | null | undefined, now: Date = new Date()): number | null {
  if (!oldestUnpaidAt) return null;
  const t = new Date(oldestUnpaidAt).getTime();
  if (Number.isNaN(t)) return null;
  return Math.max(0, Math.floor((now.getTime() - t) / 86_400_000));
}

export type AgingBucket = "0-7" | "8-30" | "31-60" | ">60";

export function agingBucket(days: number): AgingBucket {
  if (days <= 7) return "0-7";
  if (days <= 30) return "8-30";
  if (days <= 60) return "31-60";
  return ">60";
}
