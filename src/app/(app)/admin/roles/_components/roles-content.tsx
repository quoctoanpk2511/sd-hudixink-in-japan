import { AccessDenied } from "@/components/layout/access-denied";
import { getSessionUser } from "@/components/layout/session";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { getT } from "@/i18n/server";
import { can } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { roleLabel } from "../../labels";
import { groupPermissions, type PermissionRow } from "../role-input";
import { CreateRoleForm } from "./create-role-form";
import { PermissionMatrix, type MatrixRole } from "./permission-matrix";

export async function RolesContent() {
  const [me, t] = await Promise.all([getSessionUser(), getT()]);
  if (!can(me, "role.manage")) return <AccessDenied />;

  const supabase = await createClient();
  const [rolesRes, permsRes, rpRes] = await Promise.all([
    supabase.from("roles").select("id, code, name, is_system, created_at").order("created_at"),
    supabase.from("permissions").select("code, module, description").order("module").order("code"),
    supabase.from("role_permissions").select("role_id, permission_code").limit(5000),
  ]);
  if (rolesRes.error || permsRes.error || rpRes.error) {
    return <Alert variant="error">{t("admin.roles.loadError")}</Alert>;
  }

  const sorted = ((rolesRes.data ?? []) as (MatrixRole & { is_system: boolean })[]).sort(
    // Super Admin đầu tiên, rồi vai trò hệ thống, rồi vai trò tự tạo.
    (a, b) => Number(b.code === "super_admin") - Number(a.code === "super_admin") || Number(b.is_system) - Number(a.is_system),
  );
  const roles: MatrixRole[] = sorted.map((r) => ({ id: r.id, code: r.code, name: roleLabel(r, t) }));
  const perms = (permsRes.data ?? []) as PermissionRow[];
  const groups = groupPermissions(perms);
  const granted = (rpRes.data ?? []).map((r) => `${r.role_id}|${r.permission_code}`);

  return (
    <div className="space-y-6">
      <Alert variant="warning" title={t("admin.roles.tempTitle")}>
        {t("admin.roles.tempBody")}
      </Alert>

      <Card>
        <CardHeader>
          <CardTitle>{t("admin.roles.matrixTitle")}</CardTitle>
          <CardDescription>{t("admin.roles.matrixDescription")}</CardDescription>
        </CardHeader>
        <CardContent>
          <PermissionMatrix key={granted.length + roles.length} roles={roles} groups={groups} granted={granted} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("admin.roles.newTitle")}</CardTitle>
          <CardDescription>{t("admin.roles.newDescription")}</CardDescription>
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
