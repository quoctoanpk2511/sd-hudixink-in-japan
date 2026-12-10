"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePermission } from "@/lib/auth";
import { getT } from "@/i18n/server";
import { runAction, zodFail, type ActionResult } from "@/lib/action-result";
import { createClient } from "@/lib/supabase/server";
import { sanitizeSearch } from "../orders/_lib/order-logic";
import type { CustomerHit } from "../orders/_lib/types";
import { toTransferRpcArgs, transferFormToInput, transferPermissions, transferStockSchema } from "./_lib/transfer";

export type OpenOrderOption = { id: string; soNumber: string; orderDate: string };
export type TransferResult = { orderId: string; soNumber: string };

/** Tìm khách nhận hàng tồn. Quyền: order.update (RLS còn đòi customer.read). */
export async function searchTransferCustomersAction(query: string): Promise<ActionResult<CustomerHit[]>> {
  return runAction(async () => {
    await requirePermission("order.update");
    const q = sanitizeSearch(query);
    if (q.length < 1) return [];
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("customers")
      .select("id, code, name, phone")
      .eq("is_active", true)
      .or(`name.ilike.%${q}%,code.ilike.%${q}%`)
      .order("name")
      .limit(8);
    if (error) throw error;
    return (data ?? []).map((c) => ({ id: c.id, code: c.code, name: c.name, phone: c.phone }));
  });
}

/** Các đơn đang mở của khách nhận (để thêm dòng vào). Quyền: order.update. */
export async function loadOpenOrdersAction(customerId: string): Promise<ActionResult<OpenOrderOption[]>> {
  return runAction(async () => {
    await requirePermission("order.update");
    if (!z.guid().safeParse(customerId).success) return [];
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("sales_orders")
      .select("id, so_number, order_date")
      .eq("customer_id", customerId)
      .eq("status", "OPEN")
      .order("order_date", { ascending: false })
      .limit(20);
    if (error) throw error;
    return (data ?? []).map((o) => ({ id: o.id, soNumber: o.so_number, orderDate: o.order_date }));
  });
}

/**
 * Chuyển hàng tồn sang khách khác (RPC transfer_stock_item). RPC tự kiểm tra lại: dòng phải là hàng tồn,
 * số lượng ≤ tồn, khách khác khách cũ, đơn đích đang mở; quyền order.update (+ order.create khi tạo đơn mới).
 */
export async function transferStockAction(fd: FormData): Promise<ActionResult<TransferResult>> {
  const parsed = transferStockSchema.safeParse(transferFormToInput(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const v = parsed.data;
  const t = await getT();
  return runAction(async () => {
    for (const p of transferPermissions(v)) await requirePermission(p);
    const supabase = await createClient();
    const { data: newItemId, error } = await supabase.rpc("transfer_stock_item", toTransferRpcArgs(v));
    if (error) throw error;

    const { data: line, error: lineErr } = await supabase
      .from("order_items")
      .select("sales_order_id, sales_orders(so_number)")
      .eq("id", newItemId)
      .maybeSingle();
    revalidatePath("/stock");
    revalidatePath("/orders");
    revalidatePath("/orders/[id]", "page");
    revalidatePath("/quotes");
    // Đã chuyển xong; không đọc được đơn nhận (ví dụ thiếu order.read) thì vẫn báo thành công, chỉ không có link.
    if (lineErr || !line) return { orderId: "", soNumber: "" };
    const soNumber = (line.sales_orders as unknown as { so_number: string } | null)?.so_number ?? "";

    return { orderId: line.sales_order_id, soNumber };
  }, t("stock.transfer.success"));
}
