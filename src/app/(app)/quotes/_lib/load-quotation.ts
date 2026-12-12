import "server-only";
import { createClient } from "@/lib/supabase/server";

const ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** Báo giá + khách + các mục; null nếu không thấy (hoặc không có quyền xem). */
export async function loadQuotation(id: string) {
  if (!ID.test(id)) return null;
  const supabase = await createClient();
  const [qRes, itemsRes] = await Promise.all([
    supabase.from("quotations").select("*, customers(id, code, name, phone), sales_orders(so_number)").eq("id", id).maybeSingle(),
    supabase.from("v_quotation_items").select("*").eq("quotation_id", id).order("line_no"),
  ]);
  if (qRes.error) throw qRes.error;
  if (itemsRes.error) throw itemsRes.error;
  return qRes.data ? { quotation: qRes.data, items: itemsRes.data ?? [] } : null;
}

/** Quyền sửa báo giá: lưu là ghi lại mọi mục nên phải thấy được giá và giá vốn (RPC kiểm tra lại). */
export const EDIT_RULE = { allOf: ["quote.write", "order.read", "finance.view_price", "finance.view_cost"] } as const;
