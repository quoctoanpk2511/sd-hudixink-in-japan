import { AccessDenied } from "@/components/layout/access-denied";
import { getSessionUser } from "@/components/layout/session";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TBody, TCell, THead, THeadCell, TRow } from "@/components/ui/table";
import { can } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatDateTimeVN } from "../../../settings/settings-meta";
import { CreateUserForm } from "./create-user-form";
import { UserActions, type UserRowData } from "./user-actions";

export async function UsersContent() {
  const me = await getSessionUser();
  if (!can(me, "user.manage")) return <AccessDenied />;

  const supabase = await createClient();
  const [usersRes, rolesRes] = await Promise.all([
    supabase.rpc("admin_list_users"),
    supabase.from("roles").select("code, name").order("name"),
  ]);
  const roles = (rolesRes.data ?? []) as { code: string; name: string }[];
  const roleName = new Map(roles.map((r) => [r.code, r.name]));
  const users: UserRowData[] = (usersRes.data ?? []).map((u) => ({
    id: u.id,
    email: u.email,
    fullName: u.full_name,
    region: u.region,
    isActive: u.is_active,
    roleCodes: u.role_codes ?? [],
    isSelf: u.id === me.id,
  }));
  const lastSignIn = new Map((usersRes.data ?? []).map((u) => [u.id, u.last_sign_in_at as string | null]));

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Tài khoản · アカウント</CardTitle>
          <CardDescription>{users.length} tài khoản. Khoá tài khoản sẽ chặn đăng nhập ngay lập tức.</CardDescription>
        </CardHeader>
        <CardContent>
          {usersRes.error ? (
            <p role="alert" className="text-sm text-shu-ink">
              Không tải được danh sách người dùng.
            </p>
          ) : (
            <Table caption="Danh sách tài khoản" wrapperClassName="shadow-none">
              <THead>
                <tr>
                  <THeadCell>Người dùng</THeadCell>
                  <THeadCell>Khu vực</THeadCell>
                  <THeadCell>Vai trò</THeadCell>
                  <THeadCell>Trạng thái</THeadCell>
                  <THeadCell>Đăng nhập gần nhất</THeadCell>
                  <THeadCell align="right">
                    <span className="sr-only">Thao tác</span>
                  </THeadCell>
                </tr>
              </THead>
              <TBody>
                {users.map((u) => (
                  <TRow key={u.id}>
                    <TCell>
                      <p className="font-medium">{u.fullName || "(chưa đặt tên)"}</p>
                      <p className="text-xs text-ink-muted">{u.email}</p>
                    </TCell>
                    <TCell>{u.region ?? "—"}</TCell>
                    <TCell>
                      <div className="flex flex-wrap gap-1">
                        {u.roleCodes.length === 0 ? <span className="text-ink-muted">—</span> : null}
                        {u.roleCodes.map((c) => (
                          <Badge key={c} variant={c === "super_admin" ? "shu" : "indigo"}>
                            {roleName.get(c) ?? c}
                          </Badge>
                        ))}
                      </div>
                    </TCell>
                    <TCell>
                      <Badge variant={u.isActive ? "matcha" : "neutral"}>{u.isActive ? "Đang hoạt động" : "Đã khoá"}</Badge>
                    </TCell>
                    <TCell className="whitespace-nowrap tabular-nums">{formatDateTimeVN(lastSignIn.get(u.id))}</TCell>
                    <TCell align="right">
                      <UserActions user={u} roles={roles} />
                    </TCell>
                  </TRow>
                ))}
              </TBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Tạo tài khoản mới · 新規</CardTitle>
          <CardDescription>Đăng ký công khai đã tắt: tài khoản chỉ được tạo tại đây.</CardDescription>
        </CardHeader>
        <CardContent>
          <CreateUserForm roles={roles} />
        </CardContent>
      </Card>
    </div>
  );
}

export function UsersSkeleton() {
  return (
    <Card aria-hidden="true">
      <CardHeader>
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-4 w-64 max-w-full" />
      </CardHeader>
      <CardContent className="space-y-3">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-12 w-full" />
        ))}
      </CardContent>
    </Card>
  );
}
