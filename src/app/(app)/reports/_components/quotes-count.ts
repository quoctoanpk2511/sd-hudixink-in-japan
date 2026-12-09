import "server-only";
import { createClient } from "@/lib/supabase/server";

/** Đếm dòng chờ báo giá / chờ phản hồi, và số ngày của báo giá chờ lâu nhất (chỉ để theo dõi). */
export async function countQuoteQueues() {
  const supabase = await createClient();
  const [queue, waiting, oldest] = await Promise.all([
    supabase.from("v_quote_queue").select("id", { count: "exact", head: true }),
    supabase.from("v_quote_waiting").select("id", { count: "exact", head: true }),
    supabase.from("v_quote_waiting").select("days_waiting").order("days_waiting", { ascending: false }).limit(1),
  ]);
  for (const r of [queue, waiting, oldest]) if (r.error) throw r.error;
  return { queue: queue.count ?? 0, waiting: waiting.count ?? 0, oldestDays: oldest.data?.[0]?.days_waiting ?? null };
}
