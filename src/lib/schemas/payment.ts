import { z } from "zod";
import { id, isoDateTime, money, optionalText } from "./common";

export const PAYMENT_KINDS = ["deposit", "payment", "refund"] as const;
export const PAYMENT_METHODS = ["cash", "bank_transfer", "momo", "other"] as const;

export const paymentAllocationSchema = z.object({
  salesOrderId: id("đơn hàng"),
  amountVnd: money("Số tiền phân bổ"),
});

export const recordPaymentSchema = z
  .object({
    customerId: id("khách hàng"),
    amountVnd: money("Số tiền").refine((n) => n > 0, { error: "Số tiền phải lớn hơn 0" }),
    kind: z.enum(PAYMENT_KINDS, { error: "Loại thanh toán không hợp lệ" }).default("payment"),
    method: z.enum(PAYMENT_METHODS, { error: "Phương thức không hợp lệ" }).default("bank_transfer"),
    paidAt: isoDateTime("Thời điểm thanh toán"),
    reference: optionalText(200),
    note: optionalText(1000),
    allocations: z.array(paymentAllocationSchema).default([]),
  })
  .refine((v) => v.allocations.reduce((s, a) => s + a.amountVnd, 0) <= v.amountVnd, {
    path: ["allocations"],
    error: "Tổng phân bổ vượt quá số tiền thanh toán",
  });
export type RecordPaymentInput = z.infer<typeof recordPaymentSchema>;

export const cancelPaymentSchema = z.object({
  paymentId: id("khoản thanh toán"),
  reason: z.string({ error: "Vui lòng nhập lý do" }).trim().min(1, { error: "Vui lòng nhập lý do" }),
});
