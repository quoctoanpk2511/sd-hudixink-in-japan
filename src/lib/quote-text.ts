import { formatVND } from "@/lib/format";

export type QuoteLine = { name: string; qty: number; unitPriceVnd: number };

/**
 * Mẫu PLAN §3.8:
 * "Chị Xuân ơi, đơn SO-2026-0012: 1 Curel sữa rửa mặt 150ml — 320.000 ₫; 1 Cure Aqua Gel — 520.000 ₫. Tổng 840.000 ₫."
 * Giá mỗi dòng là thành tiền (qty × đơn giá). Dòng qty > 1 ghi thêm "(đơn giá × qty)" cho khách dễ đối chiếu.
 */
export function buildQuoteMessage(input: {
  customerName: string;
  soNumber: string;
  /** Loại chứng từ trong câu, mặc định "đơn". */
  docLabel?: string;
  lines: readonly QuoteLine[];
}): string {
  const parts = input.lines.map((l) => {
    const amount = l.qty * l.unitPriceVnd;
    const detail = l.qty > 1 ? ` (${formatVND(l.unitPriceVnd)} × ${l.qty})` : "";
    return `${l.qty} ${l.name} — ${formatVND(amount)}${detail}`;
  });
  const total = input.lines.reduce((s, l) => s + l.qty * l.unitPriceVnd, 0);
  return `${input.customerName} ơi, ${input.docLabel ?? "đơn"} ${input.soNumber}: ${parts.join("; ")}. Tổng ${formatVND(total)}.`;
}
