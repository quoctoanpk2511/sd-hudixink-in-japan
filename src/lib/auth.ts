import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { hasPermission, type Permission, type PermissionRule } from "@/lib/permissions";

export type CurrentUser = {
  id: string;
  email: string;
  fullName: string;
  region: "JP" | "VN" | null;
  roles: { code: string; name: string }[];
  permissions: string[];
};

/**
 * Data Access Layer: người dùng hiện tại + vai trò + quyền.
 * Đọc session (request-time) nên mọi component gọi hàm này phải nằm trong <Suspense>.
 * Chưa đăng nhập hoặc tài khoản bị khoá thì chuyển về /login.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser> => {
  const supabase = await createClient();
  const { data: claimsData, error } = await supabase.auth.getClaims();
  const claims = claimsData?.claims;
  if (error || !claims?.sub) redirect("/login");

  const userId = claims.sub;
  const [profileRes, rolesRes, permsRes, emailRes] = await Promise.all([
    supabase.from("profiles").select("full_name, region, is_active, email_verified_at").eq("id", userId).maybeSingle(),
    supabase.from("user_roles").select("roles(code, name)").eq("user_id", userId),
    supabase.rpc("current_permissions"),
    supabase.from("app_settings").select("value").eq("key", "email_enabled").maybeSingle(),
  ]);

  const profile = profileRes.data as
    | { full_name: string; region: "JP" | "VN" | null; is_active: boolean; email_verified_at: string | null }
    | null;
  if (!profile || !profile.is_active) {
    // Server Component không ghi được cookie: để proxy.ts đăng xuất (xoá cookie) tại /login?reason=inactive.
    redirect("/login?reason=inactive");
  }

  // Bật xác minh email: lần đầu đăng nhập (hoặc sau khi quản trị đặt lại mật khẩu) phải nhập mã.
  if (emailRes.data?.value === true && !profile.email_verified_at) redirect("/verify-email");

  const roles = ((rolesRes.data ?? []) as unknown as { roles: { code: string; name: string } | null }[])
    .map((r) => r.roles)
    .filter((r): r is { code: string; name: string } => r !== null);

  const permissions = ((permsRes.data ?? []) as unknown[]).map(String);

  return {
    id: userId,
    email: String(claims.email ?? ""),
    fullName: profile.full_name,
    region: profile.region,
    roles,
    permissions,
  };
});

/** Email của phiên đăng nhập, kể cả khi chưa xác minh (trang /verify-email). Chưa đăng nhập / bị khoá thì null. */
export async function getSessionEmail(): Promise<{ id: string; email: string; verified: boolean } | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (error || !claims?.sub || !claims.email) return null;
  const { data: profile } = await supabase
    .from("profiles")
    .select("is_active, email_verified_at")
    .eq("id", claims.sub)
    .maybeSingle();
  if (!profile?.is_active) return null;
  return { id: claims.sub, email: String(claims.email), verified: profile.email_verified_at !== null };
}

export function can(user: CurrentUser, rule: PermissionRule | undefined) {
  return hasPermission(user.permissions, rule);
}

export class PermissionError extends Error {
  constructor(public readonly permission: Permission) {
    super(`Bạn không có quyền thực hiện thao tác này (${permission}).`);
    this.name = "PermissionError";
  }
}

/** Dùng trong Server Action: ném PermissionError nếu thiếu quyền. */
export async function requirePermission(permission: Permission): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!can(user, permission)) throw new PermissionError(permission);
  return user;
}
