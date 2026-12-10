"use server";

import { revalidatePath } from "next/cache";
import { getT } from "@/i18n/server";
import { requirePermission } from "@/lib/auth";
import { runAction, zodFail, type ActionResult } from "@/lib/action-result";
import { rolePermissionSchema } from "@/lib/schemas";
import { createClient } from "@/lib/supabase/server";
import { UserError } from "@/lib/user-error";
import { createRoleSchema } from "./role-input";

/** Bật / tắt một quyền cho một vai trò. Super Admin luôn đủ quyền nên bị khoá. Cần role.manage. */
export async function setRolePermissionAction(input: {
  roleId: string;
  permissionCode: string;
  granted: boolean;
}): Promise<ActionResult> {
  const t = await getT();
  const gate = await runAction(() => requirePermission("role.manage"));
  if (!gate.ok) return gate;
  const parsed = rolePermissionSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const { roleId, permissionCode, granted } = parsed.data;

  const result = await runAction(async () => {
    const supabase = await createClient();
    const { data: role, error: rErr } = await supabase.from("roles").select("code").eq("id", roleId).maybeSingle();
    if (rErr) throw rErr;
    if (!role) throw new UserError(t("admin.roles.notFound"));
    if (role.code === "super_admin") throw new UserError(t("admin.roles.superLocked"));

    if (granted) {
      const { error } = await supabase
        .from("role_permissions")
        .upsert({ role_id: roleId, permission_code: permissionCode }, { onConflict: "role_id,permission_code", ignoreDuplicates: true });
      if (error) throw error;
    } else {
      const { error } = await supabase
        .from("role_permissions")
        .delete()
        .eq("role_id", roleId)
        .eq("permission_code", permissionCode);
      if (error) throw error;
    }
  });
  if (result.ok) revalidatePath("/admin/roles");
  return result;
}

/** Tạo vai trò mới (không phải vai trò hệ thống). Cần role.manage. */
export async function createRoleAction(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const t = await getT();
  const gate = await runAction(() => requirePermission("role.manage"));
  if (!gate.ok) return gate;
  const parsed = createRoleSchema.safeParse({
    code: formData.get("code"),
    name: formData.get("name"),
    description: formData.get("description"),
  });
  if (!parsed.success) return zodFail(parsed.error);

  const result = await runAction(async () => {
    const supabase = await createClient();
    const { error } = await supabase.from("roles").insert({
      code: parsed.data.code,
      name: parsed.data.name,
      description: parsed.data.description,
      is_system: false,
    });
    if (error) {
      if (error.code === "23505") throw new UserError(t("admin.roles.codeExists"));
      throw error;
    }
  }, t("admin.roles.created"));
  if (result.ok) revalidatePath("/admin/roles");
  return result;
}
