import { AccessDenied } from "@/components/layout/access-denied";
import { getSessionUser } from "@/components/layout/session";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TBody, TCell, THead, THeadCell, TRow } from "@/components/ui/table";
import { getT } from "@/i18n/server";
import { can } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatDateTimeVN } from "../../../settings/settings-meta";
import { roleLabel } from "../../labels";
import { CreateUserForm } from "./create-user-form";
import { UserActions, type UserRowData } from "./user-actions";

export async function UsersContent() {
  const [me, t] = await Promise.all([getSessionUser(), getT()]);
  if (!can(me, "user.manage")) return <AccessDenied />;

  const supabase = await createClient();
  const [usersRes, rolesRes] = await Promise.all([
    supabase.rpc("admin_list_users"),
    supabase.from("roles").select("code, name").order("name"),
  ]);
  const roles = ((rolesRes.data ?? []) as { code: string; name: string }[]).map((r) => ({
    code: r.code,
    name: roleLabel(r, t),
  }));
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
          <CardTitle>{t("admin.users.accountsTitle")}</CardTitle>
          <CardDescription>{t("admin.users.accountsDescription", { n: users.length })}</CardDescription>
        </CardHeader>
        <CardContent>
          {usersRes.error ? (
            <p role="alert" className="text-sm text-shu-ink">
              {t("admin.users.loadError")}
            </p>
          ) : (
            <Table caption={t("admin.users.caption")} wrapperClassName="shadow-none">
              <THead>
                <tr>
                  <THeadCell>{t("admin.users.colUser")}</THeadCell>
                  <THeadCell>{t("admin.users.colRegion")}</THeadCell>
                  <THeadCell>{t("admin.users.colRoles")}</THeadCell>
                  <THeadCell>{t("admin.users.colStatus")}</THeadCell>
                  <THeadCell>{t("admin.users.colLastSignIn")}</THeadCell>
                  <THeadCell align="right">
                    <span className="sr-only">{t("admin.users.colActions")}</span>
                  </THeadCell>
                </tr>
              </THead>
              <TBody>
                {users.map((u) => (
                  <TRow key={u.id}>
                    <TCell>
                      <p className="font-medium">{u.fullName || t("admin.users.unnamed")}</p>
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
                      <Badge variant={u.isActive ? "matcha" : "neutral"}>{u.isActive ? t("admin.users.active") : t("admin.users.locked")}</Badge>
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
          <CardTitle>{t("admin.users.newTitle")}</CardTitle>
          <CardDescription>{t("admin.users.newDescription")}</CardDescription>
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
