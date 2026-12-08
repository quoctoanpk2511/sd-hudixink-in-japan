import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { requireSupabaseEnv } from "./env";
import type { Database } from "./database.types";

/**
 * Supabase client cho Server Component / Server Action / Route Handler.
 * Tạo mới cho mỗi request. Đọc cookies() nên phải chạy trong <Suspense>.
 */
export async function createClient() {
  // Đọc cookies() trước: khi prerender, Next hoãn (postpone) tại đây thay vì ném lỗi thiếu env.
  const cookieStore = await cookies();
  const { url, key } = requireSupabaseEnv();

  return createServerClient<Database>(url, key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Gọi từ Server Component (không ghi được cookie): proxy.ts đã refresh session.
        }
      },
    },
  });
}
