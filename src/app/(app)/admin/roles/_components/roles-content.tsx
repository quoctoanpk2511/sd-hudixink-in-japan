import { AccessDenied } from "@/components/layout/access-denied";
import { getSessionUser } from "@/components/layout/session";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { can } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { groupPermissions, type PermissionRow } from "../role-input";
import { CreateRoleForm } from "./create-role-form";
import { PermissionMatrix, type MatrixRole } from "./permission-matrix";

export async function RolesContent() {
  const me = await getSessionUser();
  if (!can(me, "role.manage")) return <AccessDenied />;

  const supabase = await createClient();
  const [rolesRes, permsRes, rpRes] = await Promise.all([
    supabase.from("roles").select("id, code, name, is_system, created_at").order("created_at"),
    supabase.from("permissions").select("code, module, description").order("module").order("code"),
    supabase.from("role_permissions").select("role_id, permission_code").limit(5000),
  ]);
  if (rolesRes.error || permsRes.error || rpRes.error) {
    return (
      <Alert variant="error">Không tải được dữ liệu vai trò và quyền. Hãy tải lại trang.</Alert>
    );
  }

  const roles = ((rolesRes.data ?? []) as (MatrixRole & { is_system: boolean })[]).sort(
    // Super Admin đầu tiên, rồi vai trò hệ thống, rồi vai trò tự tạo.
    (a, b) => Number(b.code === "super_admin") - Number(a.code === "super_admin") || Number(b.is_system) - Number(a.is_system),
  );
  const perms = (permsRes.data ?? []) as PermissionRow[];
  const groups = groupPermissions(perms);
  const granted = (rpRes.data ?? []).map((r) => `${r.role_id}|${r.permission_code}`);

  return (
    <div className="space-y-6">
      <Alert variant="warning" title="Cấu hình tạm thời">
        Tạm thời Admin JP và Admin VN được xem toàn bộ (lợi nhuận, báo cáo, thanh toán). Super Admin có thể tắt từng quyền
        ngay trong bảng dưới đây.
      </Alert>

      <Card>
        <CardHeader>
          <CardTitle>Ma trận vai trò × quyền · 権限</CardTitle>
          <CardDescription>
            Tick để cấp hoặc thu hồi quyền; thay đổi có hiệu lực ngay ở lần tải trang tiếp theo của người dùng. Super Admin
            luôn đủ quyền (khoá).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <PermissionMatrix key={granted.length + roles.length} roles={roles} groups={groups} granted={granted} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Tạo vai trò mới · 新規</CardTitle>
          <CardDescription>Vai trò mới chưa có quyền nào; cấp quyền bằng bảng ở trên.</CardDescription>
        </CardHeader>
        <CardContent>
          <CreateRoleForm />
        </CardContent>
      </Card>
    </div>
  );
}

export function RolesSkeleton() {
  return (
    <div className="space-y-6" aria-hidden="true">
      <Skeleton className="h-16 w-full" />
      <Card>
        <CardHeader>
          <Skeleton className="h-5 w-56" />
        </CardHeader>
        <CardContent className="space-y-2">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-11 w-full" />
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
