import "server-only";
import { createClient } from "@/lib/supabase/server";

export type OwnerOption = { id: string; name: string };

/** Người có thể phụ trách chứng từ: mọi tài khoản đang hoạt động. */
export async function loadOwners(): Promise<OwnerOption[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("profiles").select("id, full_name").eq("is_active", true).order("full_name");
  if (error) throw error;
  return (data ?? []).map((p) => ({ id: p.id, name: p.full_name }));
}

/** Tên theo id (kể cả tài khoản đã khoá) để hiện người tạo / người phụ trách. */
export async function loadProfileNames(ids: readonly (string | null | undefined)[]): Promise<Map<string, string>> {
  const unique = [...new Set(ids.filter((x): x is string => !!x))];
  if (unique.length === 0) return new Map();
  const supabase = await createClient();
  const { data, error } = await supabase.from("profiles").select("id, full_name").in("id", unique);
  if (error) throw error;
  return new Map((data ?? []).map((p) => [p.id, p.full_name]));
}
