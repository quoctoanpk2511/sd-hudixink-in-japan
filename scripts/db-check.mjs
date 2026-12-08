#!/usr/bin/env node
/**
 * Kiểm tra migration + seed + RLS mà không cần Docker.
 * Chạy toàn bộ supabase/migrations/*.sql và supabase/seed.sql trên PGlite (Postgres WASM)
 * với một bản giả lập tối thiểu của schema `auth` và các role của Supabase,
 * rồi đóng vai từng người dùng để kiểm tra quyền và công thức tài chính.
 *
 *   npm run db:check
 */
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const migrationsDir = path.join(root, "supabase", "migrations");

const USERS = {
  super: "00000000-0000-4000-8000-000000000001",
  jp: "00000000-0000-4000-8000-000000000002",
  vn: "00000000-0000-4000-8000-000000000003",
};

/** Giả lập phần Supabase mà migration phụ thuộc vào. */
const SUPABASE_STUB = `
  create schema if not exists extensions;
  create extension if not exists pgcrypto with schema extensions;

  do $$ begin
    if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
    if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
    if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if;
  end $$;

  create schema auth;
  create table auth.users (
    instance_id uuid, id uuid primary key, aud text, role text, email text unique,
    encrypted_password text, email_confirmed_at timestamptz,
    raw_app_meta_data jsonb, raw_user_meta_data jsonb,
    created_at timestamptz, updated_at timestamptz,
    confirmation_token text, recovery_token text, email_change_token_new text, email_change text
  );
  create table auth.identities (
    id uuid primary key, user_id uuid references auth.users (id) on delete cascade,
    provider_id text, identity_data jsonb, provider text,
    last_sign_in_at timestamptz, created_at timestamptz, updated_at timestamptz
  );
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(coalesce(
      current_setting('request.jwt.claim.sub', true),
      current_setting('request.jwt.claims', true)::jsonb ->> 'sub'
    ), '')::uuid
  $$;

  grant usage on schema public, auth, extensions to anon, authenticated, service_role;
  grant execute on function auth.uid() to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
  alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
`;

let failures = 0;
let passes = 0;

function check(name, ok, detail = "") {
  if (ok) {
    passes++;
    console.log(`  ✓ ${name}`);
  } else {
    failures++;
    console.log(`  ✗ ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

async function main() {
  const db = new PGlite({ extensions: { pg_trgm, pgcrypto } });
  await db.exec(SUPABASE_STUB);

  const files = (await readdir(migrationsDir)).filter((f) => f.endsWith(".sql")).sort();
  console.log("Migrations:");
  for (const file of files) {
    const sql = await readFile(path.join(migrationsDir, file), "utf8");
    try {
      await db.exec(sql);
      console.log(`  ✓ ${file}`);
    } catch (err) {
      console.error(`  ✗ ${file}\n    ${err.message}`);
      process.exit(1);
    }
  }

  console.log("Seed:");
  try {
    await db.exec(await readFile(path.join(root, "supabase", "seed.sql"), "utf8"));
    console.log("  ✓ seed.sql");
  } catch (err) {
    console.error(`  ✗ seed.sql\n    ${err.message}`);
    process.exit(1);
  }

  /** Chạy câu lệnh dưới vai trò `authenticated` với user cho trước (hoặc `anon`). */
  async function as(userId, sql, params = []) {
    await db.exec("begin");
    try {
      if (userId) {
        await db.query("select set_config('request.jwt.claim.sub', $1, true)", [userId]);
        await db.exec("set local role authenticated");
      } else {
        await db.query("select set_config('request.jwt.claim.sub', '', true)");
        await db.exec("set local role anon");
      }
      const res = await db.query(sql, params);
      await db.exec("commit");
      return res;
    } catch (err) {
      await db.exec("rollback");
      throw err;
    }
  }

  async function rejects(fn) {
    try {
      await fn();
      return false;
    } catch (err) {
      if (process.env.DBCHECK_VERBOSE) console.log(`      ↳ ${err.message}`);
      return true;
    }
  }

  console.log("Dữ liệu tham chiếu:");
  const counts = await db.query(`
    select (select count(*) from public.permissions)::int as perms,
           (select count(*) from public.roles where is_system)::int as roles,
           public.current_fx_rate() as fx,
           (select count(*) from public.profiles)::int as profiles`);
  const c = counts.rows[0];
  check("27 quyền", c.perms === 27, `got ${c.perms}`);
  check("3 vai trò hệ thống", c.roles === 3, `got ${c.roles}`);
  check("tỷ giá mặc định 170", Number(c.fx) === 170, `got ${c.fx}`);
  check("4 profile được tạo từ auth.users", c.profiles === 4, `got ${c.profiles}`);

  const demo = await db.query(`
    select u.email, r.code as role
    from auth.users u
    join public.user_roles ur on ur.user_id = u.id
    join public.roles r on r.id = ur.role_id
    order by u.email`);
  const demoList = demo.rows.map((r) => `${r.email}:${r.role}`).join(",");
  check(
    "tài khoản demo đúng định dạng <vùng>admin<n>",
    demoList ===
      "jpadmin1@hudixink.local:admin_jp,superadmin@hudixink.local:super_admin," +
        "vnadmin1@hudixink.local:admin_vn,vnadmin2@hudixink.local:admin_vn",
    demoList,
  );

  const so = await as(USERS.vn, "select public.next_document_number('sales_order') as n");
  check("số chứng từ dạng SO-YYYY-NNNN", /^SO-\d{4}-\d{4}$/.test(so.rows[0].n), so.rows[0].n);
  check(
    "anon không gọi được next_document_number",
    await rejects(() => as(null, "select public.next_document_number('sales_order')")),
  );

  console.log("Phân quyền:");
  const permsOf = async (u) =>
    (await as(u, "select count(*)::int as n from public.current_permissions()")).rows[0].n;
  check("super_admin có đủ 27 quyền", (await permsOf(USERS.super)) === 27);
  check("admin_jp có 11 quyền", (await permsOf(USERS.jp)) === 11);
  check("admin_vn có 15 quyền", (await permsOf(USERS.vn)) === 15);

  const anonCustomers = await as(null, "select count(*)::int as n from public.customers");
  check("anon không thấy khách hàng", anonCustomers.rows[0].n === 0);

  check(
    "admin_jp không tạo được đơn hàng",
    await rejects(() =>
      as(USERS.jp, "insert into public.sales_orders (customer_id) select id from public.customers limit 1"),
    ),
  );
  const vnInsert = await as(
    USERS.vn,
    "insert into public.sales_orders (customer_id) select id from public.customers limit 1 returning so_number, deposit_pct",
  );
  check("admin_vn tạo được đơn hàng", vnInsert.rows.length === 1);
  check("đơn mới lấy % cọc mặc định 0", Number(vnInsert.rows[0]?.deposit_pct) === 0);

  const fxUpdate = await as(
    USERS.jp,
    "update public.app_settings set value = '175' where key = 'fx_rate_jpy_vnd' returning key",
  );
  check("admin_jp sửa được tỷ giá", fxUpdate.rows.length === 1);
  const markupUpdate = await as(
    USERS.jp,
    "update public.app_settings set value = '30' where key = 'default_markup_pct' returning key",
  );
  check("admin_jp không sửa được % lãi", markupUpdate.rows.length === 0);
  const hist = await db.query(
    "select new_value, changed_by from public.app_settings_history where key = 'fx_rate_jpy_vnd' order by id desc limit 1",
  );
  check(
    "lịch sử tỷ giá ghi người sửa",
    hist.rows[0]?.changed_by === USERS.jp && Number(hist.rows[0]?.new_value) === 175,
  );
  const po = await as(
    USERS.jp,
    "insert into public.purchases (vendor_id) select id from public.vendors limit 1 returning po_number, fx_rate_jpy_vnd",
  );
  check("phiếu mua snapshot tỷ giá hiện hành (175)", Number(po.rows[0]?.fx_rate_jpy_vnd) === 175);
  check("số phiếu mua dạng PO-YYYY-NNNN", /^PO-\d{4}-\d{4}$/.test(po.rows[0]?.po_number ?? ""));

  check(
    "admin_vn không tự đổi trạng thái tài khoản",
    await rejects(() =>
      as(USERS.vn, "update public.profiles set is_active = false where id = auth.uid()"),
    ),
  );
  check(
    "không gỡ được Super Admin cuối cùng",
    await rejects(() =>
      as(USERS.super, "delete from public.user_roles where user_id = $1", [USERS.super]),
    ),
  );

  console.log("Guard theo cột / trạng thái (review Giai đoạn 0):");
  const forged = await as(
    USERS.vn,
    "insert into public.sales_orders (customer_id, so_number) select id, 'SO-2026-0099' from public.customers limit 1 returning so_number",
  );
  check("số chứng từ client gửi lên bị bỏ qua", forged.rows[0]?.so_number !== "SO-2026-0099", forged.rows[0]?.so_number);
  check(
    "không sửa được số chứng từ",
    await rejects(() => as(USERS.super, "update public.sales_orders set so_number = 'X' where so_number = $1", [forged.rows[0]?.so_number])),
  );
  await db.exec("update public.number_ranges set next_value = 100 where object = 'batch'");
  const bt = await db.query("select public.next_document_number('batch') as n");
  check("số vượt độ dài không bị cắt (BT-YYYY-100)", /^BT-\d{4}-100$/.test(bt.rows[0].n), bt.rows[0].n);

  check(
    "admin_jp (status.jp) không sửa được giá bán",
    await rejects(() => as(USERS.jp, "update public.order_items set unit_price_vnd = 1 where line_no = 1")),
  );
  check(
    "admin_jp không tự đánh dấu khách đồng ý",
    await rejects(() => as(USERS.jp, "update public.order_items set price_status = 'REJECTED' where line_no = 1")),
  );
  check(
    "admin_vn (không có purchase.write) không sửa được giá vốn",
    await rejects(() => as(USERS.vn, "update public.order_item_costs set unit_cost_jpy = 1")),
  );
  check(
    "không tạo được dòng đơn đã ở trạng thái Đã giao",
    await rejects(() =>
      as(
        USERS.vn,
        "insert into public.order_items (sales_order_id, line_no, requested_text, variant_id, status, price_status, unit_price_vnd) select oi.sales_order_id, 9, 'x', oi.variant_id, 'DELIVERED', 'ACCEPTED', 1 from public.order_items oi where line_no = 1",
      ),
    ),
  );
  check(
    "không sửa giá đã được khách đồng ý",
    await rejects(() => as(USERS.vn, "update public.order_items set unit_price_vnd = 1 where line_no = 1")),
  );
  const requote = await as(
    USERS.vn,
    "update public.order_items set unit_price_vnd = 460000, price_status = 'QUOTED' where line_no = 1 returning quoted_by, accepted_at",
  );
  check(
    "báo giá lại: hệ thống ghi người báo giá, xoá dấu đồng ý",
    requote.rows[0]?.quoted_by === USERS.vn && requote.rows[0]?.accepted_at === null,
  );
  const accept = await as(
    USERS.vn,
    "update public.order_items set price_status = 'ACCEPTED', accepted_by = $1 where line_no = 1 returning accepted_by",
    [USERS.super],
  );
  check("người đồng ý do hệ thống ghi, không giả mạo được", accept.rows[0]?.accepted_by === USERS.vn);
  await db.exec("update public.order_items set unit_price_vnd = 455000 where line_no = 1");
  check(
    "phiếu mua không tự đặt tỷ giá khác tỷ giá hiện hành",
    await rejects(() =>
      as(USERS.jp, "insert into public.purchases (vendor_id, fx_rate_jpy_vnd) select id, 1 from public.vendors limit 1"),
    ),
  );
  check(
    "tỷ giá không hợp lệ bị từ chối ('abc')",
    await rejects(() => as(USERS.jp, "update public.app_settings set value = '\"abc\"' where key = 'fx_rate_jpy_vnd'")),
  );
  check(
    "tỷ giá 0 bị từ chối",
    await rejects(() => as(USERS.jp, "update public.app_settings set value = '0' where key = 'fx_rate_jpy_vnd'")),
  );
  check(
    "không đổi vai trò của Super Admin cuối cùng (UPDATE)",
    await rejects(() =>
      as(
        USERS.super,
        "update public.user_roles set role_id = (select id from public.roles where code = 'admin_vn') where user_id = $1",
        [USERS.super],
      ),
    ),
  );
  check(
    "không khoá được Super Admin đang hoạt động cuối cùng",
    await rejects(() => as(USERS.super, "update public.profiles set is_active = false where id = $1", [USERS.super])),
  );
  check(
    "không đổi mã vai trò hệ thống",
    await rejects(() => as(USERS.super, "update public.roles set code = 'x' where code = 'super_admin'")),
  );

  console.log("Tài chính (ví dụ PLAN §3.8: ¥1.980 → bán 455.000 ₫):");
  const lineSql =
    "select unit_cost_vnd, total_cost_vnd, revenue_vnd, gross_profit_vnd, margin, is_complete from public.v_order_item_financials where line_no = 1 and requested_text like '1 kcn%'";
  const sup = (await as(USERS.super, lineSql)).rows[0];
  check("giá vốn/đv = 336.600", Number(sup?.unit_cost_vnd) === 336600, String(sup?.unit_cost_vnd));
  check("tổng chi phí = 376.600", Number(sup?.total_cost_vnd) === 376600);
  check("doanh thu = 455.000", Number(sup?.revenue_vnd) === 455000);
  check("super_admin thấy LN gộp = 78.400", Number(sup?.gross_profit_vnd) === 78400);
  check("biên LN = 0,1723", Number(sup?.margin) === 0.1723, String(sup?.margin));
  check("dòng đủ dữ liệu", sup?.is_complete === true);

  const vn = (await as(USERS.vn, lineSql)).rows[0];
  check("admin_vn thấy giá vốn", Number(vn?.unit_cost_vnd) === 336600);
  check("admin_vn KHÔNG thấy lợi nhuận", vn?.gross_profit_vnd === null && vn?.margin === null);

  const batch = (
    await as(
      USERS.super,
      "select revenue_vnd, gross_profit_vnd, needs_review_count, line_count from public.v_batch_summary where name = 'Đợt mẫu'",
    )
  ).rows[0];
  check("đợt mẫu: doanh thu 455.000", Number(batch?.revenue_vnd) === 455000);
  check("đợt mẫu: LN gộp 78.400", Number(batch?.gross_profit_vnd) === 78400);
  check("đợt mẫu: 1 dòng cần xác nhận", Number(batch?.needs_review_count) === 1);

  check(
    "không giao được hàng khi khách chưa đồng ý giá",
    await rejects(() =>
      as(USERS.vn, "update public.order_items set status = 'DELIVERED' where line_no = 2"),
    ),
  );
  check(
    "không xoá được dòng đơn (không có policy DELETE)",
    (await as(USERS.super, "delete from public.order_items returning id")).rows.length === 0,
  );

  await db.close();
  console.log(`\n${passes} đạt, ${failures} lỗi`);
  if (failures > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
