import "server-only";
import { createClient } from "@/lib/supabase/server";

/** Đếm dòng chờ báo giá / chờ phản hồi / quá hạn nhắc. */
export async function countQuoteQueues() {
  const supabase = await createClient();
  const [queue, waiting, overdue] = await Promise.all([
    supabase.from("v_quote_queue").select("id", { count: "exact", head: true }),
    supabase.from("v_quote_waiting").select("id", { count: "exact", head: true }),
    // is_overdue chưa có trong database.types.ts (view mới): lọc bằng chuỗi.
    supabase.from("v_quote_waiting").select("id", { count: "exact", head: true }).filter("is_overdue", "eq", true),
  ]);
  for (const r of [queue, waiting, overdue]) if (r.error) throw r.error;
  return { queue: queue.count ?? 0, waiting: waiting.count ?? 0, overdue: overdue.count ?? 0 };
}
