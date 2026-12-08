import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";

/**
 * Client dùng service role (SUPABASE_SECRET_KEY), bỏ qua RLS.
 * Chỉ gọi trong Server Action sau khi đã requirePermission (ví dụ tạo user). Không import từ code browser.
 */
export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) {
    throw new Error("Thiếu NEXT_PUBLIC_SUPABASE_URL hoặc SUPABASE_SECRET_KEY. Xem .env.example.");
  }
  return createClient<Database>(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}
