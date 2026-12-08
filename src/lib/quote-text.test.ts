import { describe, expect, it } from "vitest";
import { formatVND } from "./format";
import { buildQuoteMessage } from "./quote-text";

describe("buildQuoteMessage", () => {
  it("đúng mẫu PLAN §3.8", () => {
    const msg = buildQuoteMessage({
      customerName: "Chị Xuân",
      soNumber: "SO-2026-0012",
      lines: [
        { name: "Curel sữa rửa mặt 150ml", qty: 1, unitPriceVnd: 320000 },
        { name: "Cure Aqua Gel", qty: 1, unitPriceVnd: 520000 },
      ],
    });
    expect(msg).toBe(
      `Chị Xuân ơi, đơn SO-2026-0012: 1 Curel sữa rửa mặt 150ml — ${formatVND(320000)}; 1 Cure Aqua Gel — ${formatVND(520000)}. Tổng ${formatVND(840000)}.`,
    );
  });
  it("qty > 1: thành tiền và ghi đơn giá", () => {
    const msg = buildQuoteMessage({
      customerName: "A",
      soNumber: "SO-1",
      lines: [{ name: "Kem", qty: 2, unitPriceVnd: 455000 }],
    });
    expect(msg).toContain(`2 Kem — ${formatVND(910000)} (${formatVND(455000)} × 2)`);
    expect(msg.endsWith(`Tổng ${formatVND(910000)}.`)).toBe(true);
  });
});
