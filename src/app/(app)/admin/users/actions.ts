"use server";

import { revalidatePath } from "next/cache";
import { PermissionError, requirePermission } from "@/lib/auth";
import { runAction, zodFail, type ActionResult } from "@/lib/action-result";
import { createUserSchema, resetPasswordSchema } from "@/lib/schemas";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { UserError } from "../user-error";
import { editUserSchema, setActiveSchema, userFormToObject } from "./user-input";

type Supabase = Awaited<ReturnType<typeof createClient>>;

async function roleIdsByCode(supabase: Supabase, codes: string[]): Promise<Map<string, string>> {
  const { data, error } = await supabase.from("roles").select("id, code").in("code", codes);
  if (error) throw error;
  const map = new Map((data ?? []).map((r) => [r.code, r.id]));
  const missing = codes.filter((c) => !map.has(c));
  if (missing.length) throw new UserError(`Vai trò không tồn tại: ${missing.join(", ")}`);
  return map;
}

/** Tạo tài khoản: auth.admin.createUser (service role) + gán vai trò. Cần user.manage. */
export async function createUserAction(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const gate = await runAction(() => requirePermission("user.manage"));
  if (!gate.ok) return gate;
  const parsed = createUserSchema.safeParse(userFormToObject(formData));
  if (!parsed.success) return zodFail(parsed.error);
  const input = parsed.data;

  const result = await runAction(async () => {
    const me = gate.data;
    const supabase = await createClient();
    const roleIds = await roleIdsByCode(supabase, input.roleCodes);

    const admin = createAdminClient();
    const { data: created, error } = await admin.auth.admin.createUser({
      email: input.email,
      password: input.password,
      email_confirm: true,
      user_metadata: { full_name: input.fullName, region: input.region },
    });
    if (error || !created.user) {
      const dup = error?.message?.toLowerCase().includes("already");
      throw new UserError(dup ? "Email này đã được dùng cho tài khoản khác." : "Không tạo được tài khoản. Kiểm tra email và mật khẩu.");
    }
    const userId = created.user.id;

    const { error: grantError } = await supabase
      .from("user_roles")
      .insert([...roleIds.values()].map((role_id) => ({ user_id: userId, role_id, granted_by: me.id })));
    if (grantError) {
      await admin.auth.admin.deleteUser(userId); // hoàn tác để không để lại tài khoản không có vai trò
      throw grantError;
    }
  }, "Đã tạo tài khoản. Hãy gửi mật khẩu tạm cho người dùng và nhắc đổi sau khi đăng nhập.");
  if (result.ok) revalidatePath("/admin/users");
  return result;
}

/** Sửa họ tên, khu vực, vai trò. */
export async function updateUserAction(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const gate = await runAction(() => requirePermission("user.manage"));
  if (!gate.ok) return gate;
  const parsed = editUserSchema.safeParse(userFormToObject(formData));
  if (!parsed.success) return zodFail(parsed.error);
  const input = parsed.data;

  const result = await runAction(async () => {
    const supabase = await createClient();
    const wanted = await roleIdsByCode(supabase, input.roleCodes);

    const { error: pErr } = await supabase
      .from("profiles")
      .update({ full_name: input.fullName, region: input.region })
      .eq("id", input.userId);
    if (pErr) throw pErr;

    const { data: current, error: cErr } = await supabase.from("user_roles").select("role_id").eq("user_id", input.userId);
    if (cErr) throw cErr;
    const have = new Set((current ?? []).map((r) => r.role_id));
    const want = new Set(wanted.values());
    const toAdd = [...want].filter((id) => !have.has(id));
    const toRemove = [...have].filter((id) => !want.has(id));

    if (toAdd.length) {
      const { error } = await supabase
        .from("user_roles")
        .insert(toAdd.map((role_id) => ({ user_id: input.userId, role_id, granted_by: gate.data.id })));
      if (error) throw error;
    }
    if (toRemove.length) {
      const { error } = await supabase.from("user_roles").delete().eq("user_id", input.userId).in("role_id", toRemove);
      if (error) throw error;
    }
  }, "Đã cập nhật người dùng.");
  if (result.ok) revalidatePath("/admin/users");
  return result;
}

/** Khoá / mở tài khoản (profiles.is_active). DB chặn khoá Super Admin cuối cùng. */
export async function setUserActiveAction(formData: FormData): Promise<ActionResult> {
  const gate = await runAction(() => requirePermission("user.manage"));
  if (!gate.ok) return gate;
  const parsed = setActiveSchema.safeParse(userFormToObject(formData));
  if (!parsed.success) return zodFail(parsed.error);
  if (!parsed.data.isActive && parsed.data.userId === gate.data.id) {
    return { ok: false, error: "Bạn không thể tự khoá tài khoản của chính mình." };
  }
  const result = await runAction(async () => {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("profiles")
      .update({ is_active: parsed.data.isActive })
      .eq("id", parsed.data.userId)
      .select("id");
    if (error) throw error;
    if (!data?.length) throw new PermissionError("user.manage");
  }, parsed.data.isActive ? "Đã mở khoá tài khoản." : "Đã khoá tài khoản.");
  if (result.ok) revalidatePath("/admin/users");
  return result;
}

/** Đặt lại mật khẩu (service role). Cần user.manage. */
export async function resetPasswordAction(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const gate = await runAction(() => requirePermission("user.manage"));
  if (!gate.ok) return gate;
  const parsed = resetPasswordSchema.safeParse(userFormToObject(formData));
  if (!parsed.success) return zodFail(parsed.error);

  return runAction(async () => {
    const admin = createAdminClient();
    const { error } = await admin.auth.admin.updateUserById(parsed.data.userId, { password: parsed.data.password });
    if (error) throw new UserError("Không đặt lại được mật khẩu. Hãy thử mật khẩu khác.");
  }, "Đã đặt lại mật khẩu. Hãy gửi mật khẩu mới cho người dùng.");
}
