/**
 * Tạo tài khoản nội bộ và gán vai trò (đăng ký công khai đã bị tắt).
 *
 *   npm run user:create -- --email jp@example.com --name "Admin Nhật" --role admin_jp --region JP
 *
 * Cần trong .env.local: NEXT_PUBLIC_SUPABASE_URL và SUPABASE_SECRET_KEY (service role / secret key).
 * Mật khẩu tạm được sinh ngẫu nhiên và in ra một lần; người dùng nên đổi sau khi đăng nhập.
 */
import { randomBytes } from "node:crypto";
import { parseArgs } from "node:util";
import { createClient } from "@supabase/supabase-js";

const { values } = parseArgs({
  options: {
    email: { type: "string" },
    name: { type: "string" },
    role: { type: "string" },
    region: { type: "string" },
    password: { type: "string" },
  },
});

function fail(message: string): never {
  console.error(`✗ ${message}`);
  process.exit(1);
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;
if (!url || !secret) fail("Thiếu NEXT_PUBLIC_SUPABASE_URL hoặc SUPABASE_SECRET_KEY trong .env.local");
if (!values.email || !values.name || !values.role) {
  fail('Cú pháp: --email <email> --name "<họ tên>" --role <super_admin|admin_jp|admin_vn|...> [--region JP|VN]');
}
if (values.region && !["JP", "VN"].includes(values.region)) fail("--region phải là JP hoặc VN");

const supabase = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });

const { data: role, error: roleError } = await supabase
  .from("roles")
  .select("id, code, name")
  .eq("code", values.role)
  .maybeSingle();
if (roleError) fail(roleError.message);
if (!role) fail(`Không có vai trò "${values.role}"`);

const password = values.password ?? randomBytes(12).toString("base64url");

const { data: created, error: createError } = await supabase.auth.admin.createUser({
  email: values.email,
  password,
  email_confirm: true,
  user_metadata: { full_name: values.name, region: values.region ?? null },
});
if (createError || !created.user) fail(createError?.message ?? "Không tạo được người dùng");

const { error: grantError } = await supabase
  .from("user_roles")
  .insert({ user_id: created.user.id, role_id: role.id });
if (grantError) fail(`Đã tạo user nhưng gán vai trò lỗi: ${grantError.message}`);

console.log(`✓ Đã tạo ${values.email} (${role.name})`);
if (!values.password) console.log(`  Mật khẩu tạm: ${password}`);
