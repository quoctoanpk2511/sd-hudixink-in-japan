import { connection } from "next/server";
import { getCurrentUser } from "@/lib/auth";

/**
 * Đọc người dùng hiện tại ở request-time. `connection()` đánh dấu phần render là động,
 * nên prerender dừng tại ranh giới <Suspense> thay vì chạy vào Supabase
 * (kể cả khi build mà chưa có biến môi trường).
 */
export async function getSessionUser() {
  await connection();
  return getCurrentUser();
}
