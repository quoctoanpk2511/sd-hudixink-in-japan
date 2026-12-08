import "server-only";
import { createClient } from "@/lib/supabase/server";

export async function getBatch(batchId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.from("batches").select("*, carriers(name)").eq("id", batchId).maybeSingle();
  if (error) throw error;
  return data;
}

export type BatchRow = NonNullable<Awaited<ReturnType<typeof getBatch>>>;

export async function getActiveCarriers() {
  const supabase = await createClient();
  const { data, error } = await supabase.from("carriers").select("id, name").eq("is_active", true).order("name");
  if (error) throw error;
  return data ?? [];
}
