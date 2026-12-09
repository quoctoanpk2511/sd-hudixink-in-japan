/**
 * Chuyển hàng tồn (khách từ chối báo giá) sang đơn của khách khác — PLAN §3.8, §10.
 * Logic thuần: parse form, dựng tham số RPC transfer_stock_item. Kiểm tra thật nằm ở RPC.
 */
import { z } from "zod";
import { id, optionalId, optionalText, quantity } from "@/lib/schemas";

export const transferStockSchema = z
  .object({
    itemId: id("dòng hàng"),
    qty: quantity,
    maxQty: z.coerce.number().positive(),
    customerId: id("khách nhận"),
    sourceCustomerId: optionalId,
    /** Rỗng = tạo đơn mới cho khách nhận. */
    targetOrderId: optionalId,
    note: optionalText(500),
  })
  .superRefine((v, ctx) => {
    if (v.qty > v.maxQty) {
      ctx.addIssue({ code: "custom", path: ["qty"], message: `Tối đa ${v.maxQty}` });
    }
    if (v.sourceCustomerId && v.customerId === v.sourceCustomerId) {
      ctx.addIssue({ code: "custom", path: ["customerId"], message: "Chọn khách khác với khách đã từ chối" });
    }
  });
export type TransferStockInput = z.infer<typeof transferStockSchema>;

export function transferFormToInput(fd: FormData): Record<string, unknown> {
  const get = (k: string) => {
    const v = fd.get(k);
    return typeof v === "string" ? v : "";
  };
  return {
    itemId: get("itemId"),
    qty: get("qty"),
    maxQty: get("maxQty"),
    customerId: get("customerId"),
    sourceCustomerId: get("sourceCustomerId"),
    targetOrderId: get("targetOrderId"),
    note: get("note"),
  };
}

/** Tham số RPC: đúng một trong hai — đơn đang mở có sẵn, hoặc khách để tạo đơn mới. */
export function toTransferRpcArgs(v: TransferStockInput) {
  return {
    p_item_id: v.itemId,
    p_qty: v.qty,
    p_target_order_id: v.targetOrderId ?? undefined,
    p_new_order_customer_id: v.targetOrderId ? undefined : v.customerId,
    p_note: v.note ?? undefined,
  };
}

/** Quyền cần cho một lượt chuyển: luôn order.update; tạo đơn mới cần thêm order.create (khớp RPC). */
export function transferPermissions(v: Pick<TransferStockInput, "targetOrderId">): ("order.update" | "order.create")[] {
  return v.targetOrderId ? ["order.update"] : ["order.update", "order.create"];
}
