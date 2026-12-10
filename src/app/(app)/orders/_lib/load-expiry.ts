import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Expiry } from "./expiry";

export async function loadExpiries(itemIds: string[]): Promise<Map<string, Expiry>> {
  if (itemIds.length === 0) return new Map();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("v_item_expiry")
    .select("order_item_id, expiry_date, days_left, is_warning")
    .in("order_item_id", itemIds);
  if (error) throw error;
  return new Map((data ?? []).map((r) => [r.order_item_id, { date: r.expiry_date, daysLeft: r.days_left ?? 0, warning: r.is_warning ?? false }]));
}
