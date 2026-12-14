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
  /** Tạo trong db-check: vai trò chỉ xem (có finance.view_price), không có finance.view_cost / view_profit. */
  viewer: "00000000-0000-4000-8000-0000000000a1",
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
    created_at timestamptz, updated_at timestamptz, last_sign_in_at timestamptz,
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
  -- Không cấp quyền mặc định trên bảng / hàm: giống project Supabase mới (từ 2026-05-30).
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
    // Seed dev kết thúc ở chế độ VND (như production, e2e dựa vào đó). Các kịch bản cũ bên dưới
    // tính theo yên × tỷ giá, nên db-check chuyển về JPY trước khi chạy; purchaseCurrencyChecks thử cả hai.
    const seedCur = (await db.query("select value #>> '{}' as v from public.app_settings where key = 'purchase_currency'")).rows[0]?.v;
    if (seedCur !== "VND") throw new Error(`seed phải kết thúc ở purchase_currency = VND, đang là ${seedCur}`);
    await db.exec("update public.app_settings set value = '\"JPY\"' where key = 'purchase_currency'");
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
  check("34 quyền", c.perms === 34, `got ${c.perms}`);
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
  check("super_admin có đủ 34 quyền", (await permsOf(USERS.super)) === 34);
  // 11 / 15 quyền theo PLAN §7.3 + quyền xem tạm thời (hợp đồng Giai đoạn 1 §0.1)
  // + finance.view_price (quyết định 2026-12-09, 20261210000200_price_visibility.sql)
  check("admin_jp có 18 quyền (… + settings.markup + order.cancel)", (await permsOf(USERS.jp)) === 18);
  check("admin_vn có 19 quyền (… + settings.markup)", (await permsOf(USERS.vn)) === 19);

  check("anon không đọc được khách hàng", await rejects(() => as(null, "select * from public.customers")));
  const svc = await db.query("select bool_and(has_table_privilege('service_role', oid, 'select, insert')) as ok from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r'");
  check("service_role (script tạo tài khoản) truy cập được mọi bảng", svc.rows[0].ok === true);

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
    "update public.app_settings set value = '1000' where key = 'price_rounding_vnd' returning key",
  );
  check("admin_jp không sửa được bước làm tròn giá (cần settings.write)", markupUpdate.rows.length === 0);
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
  // Hardening I1: giá đã ACCEPTED bị khoá (thống nhất với quote_order_items).
  check(
    "ACCEPTED → QUOTED sửa thẳng bảng bị chặn",
    await rejects(() =>
      as(USERS.vn, "update public.order_items set unit_price_vnd = 460000, price_status = 'QUOTED' where line_no = 1"),
    ),
  );
  await db.exec("update public.order_items set price_status = 'QUOTED' where line_no = 1");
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
  check(
    "admin_vn thấy lợi nhuận (quyền xem tạm thời §0.1)",
    Number(vn?.gross_profit_vnd) === 78400 && Number(vn?.margin) === 0.1723,
  );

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

  await phase1Checks(db, as, rejects);
  await receivablesChecks(db, as, rejects);
  await priceVisibilityChecks(db, as, rejects);
  await suggestedPriceVisibilityChecks(db, as, rejects);
  await shoppingHistoryChecks(db, as);
  await purchaseCostPrivacyChecks(db, as, rejects);
  await stockTransferChecks(db, as, rejects);
  await profileLocaleChecks(db, as, rejects);
  await markupExpiryChecks(db, as, rejects);
  await auditChecks(db, as);
  await processChecks(db, as, rejects);
  await purchaseCurrencyChecks(db, as, rejects);
  await masterDataDeleteChecks(db, as, rejects);

  await db.close();
  console.log(`\n${passes} đạt, ${failures} lỗi`);
  if (failures > 0) process.exit(1);
}

/**
 * Giai đoạn 1 (docs/contracts/phase1.md §1): RPC, state machine, guard đợt CLOSED, quyền xem mới,
 * và kịch bản tái hiện số liệu kiểu Đợt 1 — mọi dữ liệu chứng từ nhập qua RPC.
 */
async function phase1Checks(db, as, rejects) {
  const arr = (ids) => `{${ids.join(",")}}`;
  const json = (v) => JSON.stringify(v);
  /** Ngữ cảnh tin cậy (postgres, auth.uid() IS NULL): chỉ dùng để dựng master data / chỉnh đồng hồ. */
  const sys = async (sql, params = []) => (await db.query(sql, params)).rows;
  const row = async (user, sql, params = []) => (await as(user, sql, params)).rows[0];
  const val = async (user, sql, params = []) => Object.values((await row(user, sql, params)) ?? {})[0];
  const N = (x) => (x === null || x === undefined ? null : Number(x));
  const eqArr = (a, b) => JSON.stringify((a ?? []).map(Number)) === JSON.stringify(b);

  // ------------------------------------------------------------------ dữ liệu nền (tin cậy)
  await sys("update public.app_settings set value = '170' where key = 'fx_rate_jpy_vnd'");
  await sys(
    `insert into auth.users (id, email, raw_user_meta_data, last_sign_in_at)
     values ($1, 'viewer@test.local', '{"full_name":"Người xem thử"}', now())`,
    [USERS.viewer],
  );
  await sys("insert into public.roles (code, name) values ('test_viewer', 'Chỉ xem (test)')");
  await sys(`insert into public.role_permissions (role_id, permission_code)
             select r.id, p from public.roles r, unnest(array['order.read','product.read','customer.read','finance.view_price']) p
             where r.code = 'test_viewer'`);
  await sys(`insert into public.user_roles (user_id, role_id)
             select $1, id from public.roles where code = 'test_viewer'`, [USERS.viewer]);

  await sys("insert into public.brands (name) values ('Hãng thử')");
  const prod = {};
  for (const [key, name, weight] of [
    ["P1", "Sản phẩm thử 120g", 120],
    ["P2", "Sản phẩm thử 200g", 200],
    ["P3", "Sản phẩm thử 50g", 50],
  ]) {
    const p = (await sys(
      `insert into public.products (name_vi, brand_id, category_id)
       select $1, b.id, c.id from public.brands b, public.categories c
       where b.name = 'Hãng thử' and c.code = 'cosmetics' returning id`, [name]))[0];
    const v = (await sys(
      "insert into public.product_variants (product_id, weight_g) values ($1, $2) returning id",
      [p.id, weight]))[0];
    prod[key] = v.id;
  }
  const custX = (await sys("insert into public.customers (name) values ('Khách Đợt 1 X') returning id"))[0].id;
  const custY = (await sys(
    "insert into public.customers (name, group_code, markup_pct) values ('Khách Đợt 1 Y', 'family', 10) returning id"))[0].id;
  const vendor = (await sys("select id from public.vendors where name = 'Matsumoto Kiyoshi'"))[0].id;
  const carrier = (await sys("select id from public.carriers limit 1"))[0].id;

  // ------------------------------------------------------------------ hàm thuần
  console.log("Giai đoạn 1 · hàm tiện ích:");
  check(
    "giá gợi ý SQL: ¥1.980, cước 30.000 → 455.000 ₫ (khớp PLAN §3.8)",
    N(await val(USERS.vn, "select public.suggested_unit_price(1980, 170, 30000, 10000, 20, 5000)")) === 455000,
  );
  check(
    "giá gợi ý SQL dùng mặc định như suggestedPrice() (chỉ truyền giá ¥1.980, cước 30.000)",
    N(await val(USERS.vn, "select public.suggested_unit_price(1980, null, 30000)")) === 455000,
  );
  check(
    "phân bổ phần dư lớn nhất: 200.000 theo [120,400,150,120] = allocateCost()",
    eqArr(await val(USERS.vn, "select public.allocate_amounts(200000, array[120,400,150,120]::numeric[])"),
      [30380, 101266, 37974, 30380]),
  );
  check(
    "phân bổ hoà ưu tiên dòng trước: 10 theo [1,1,1] = [4,3,3]",
    eqArr(await val(USERS.vn, "select public.allocate_amounts(10, array[1,1,1]::numeric[])"), [4, 3, 3]),
  );
  check(
    "bỏ dấu tiếng Việt: 'Kem Chống Nắng ĐẸP' → 'kem chong nang dep'",
    (await val(USERS.vn, "select public.vn_unaccent('Kem Chống Nắng ĐẸP')")) === "kem chong nang dep",
  );

  // ------------------------------------------------------------------ quyền xem mới
  console.log("Giai đoạn 1 · quyền xem tạm thời:");
  for (const [who, u] of [["admin_jp", USERS.jp], ["admin_vn", USERS.vn]]) {
    const perms = (await as(u, "select array_agg(c order by c) as p from public.current_permissions() c")).rows[0].p;
    const need = ["finance.view_cost", "finance.view_profit", "report.revenue", "report.profit",
      "payment.read", "customer.read", "order.read", "product.read"];
    check(`${who} có đủ 8 quyền xem`, need.every((p) => perms.includes(p)), perms.join(","));
  }
  check(
    "admin_jp vẫn không có quyền ghi của VN (order.create, quote.write, payment.write)",
    !(await val(USERS.jp, "select public.has_permission('order.create') or public.has_permission('quote.write') or public.has_permission('payment.write')")),
  );
  const jpProfit = await row(USERS.jp,
    "select gross_profit_vnd from public.v_order_item_financials where requested_text like '1 kcn%'");
  check("admin_jp thấy lợi nhuận", N(jpProfit?.gross_profit_vnd) === 78400);
  const viewerLine = await row(USERS.viewer,
    "select unit_cost_vnd, gross_profit_vnd, revenue_vnd from public.v_order_item_financials where requested_text like '1 kcn%'");
  check(
    "vai trò thiếu finance.view_cost / view_profit: thấy doanh thu, KHÔNG thấy giá vốn và LN",
    N(viewerLine?.revenue_vnd) === 455000 && viewerLine?.unit_cost_vnd === null && viewerLine?.gross_profit_vnd === null,
  );

  // ------------------------------------------------------------------ search_variants
  console.log("Giai đoạn 1 · search_variants:");
  const s1 = (await as(USERS.jp, "select * from public.search_variants('kcn elixir')")).rows;
  check("'kcn elixir' (bí danh) → Kem chống nắng Elixir đứng đầu",
    s1[0]?.product_name === "Kem chống nắng Elixir Tone up hồng", s1[0]?.product_name);
  check("admin_jp thấy ref_cost_jpy", N(s1[0]?.ref_cost_jpy) === 1980);
  const s2 = (await as(USERS.vn, "select * from public.search_variants('kem chong nang')")).rows;
  check("không dấu 'kem chong nang' → tìm thấy sản phẩm có dấu",
    s2.some((r) => r.product_name === "Kem chống nắng Elixir Tone up hồng"));
  const s3 = (await as(USERS.vn, "select * from public.search_variants('majorlica', 3)")).rows;
  check("'majorlica' (gõ sai) → Mascara Majolica", s3[0]?.product_name === "Mascara Majolica");
  const s4 = (await as(USERS.viewer, "select * from public.search_variants('elixir')")).rows;
  check("người thiếu finance.view_cost: ref_cost_jpy = NULL", s4.length > 0 && s4.every((r) => r.ref_cost_jpy === null));
  check("anon không gọi được search_variants",
    await rejects(() => as(null, "select * from public.search_variants('elixir')")));

  // ------------------------------------------------------------------ đơn hàng
  console.log("Giai đoạn 1 · đơn hàng:");
  const createSO = (u, cust, items, deposit = null) =>
    val(u, "select public.create_sales_order($1, null, null, 'zalo', $2, null, $3::jsonb)",
      [cust, deposit, json(items)]);
  check("admin_jp không tạo được đơn qua RPC",
    await rejects(() => createSO(USERS.jp, custX, [{ requested_text: "x", qty: 1 }])));
  const so1 = await createSO(USERS.vn, custX, [
    { requested_text: "1 sản phẩm thử 120g", variant_id: prod.P1, qty: 1 },
    { requested_text: "2 sản phẩm thử 200g", variant_id: prod.P2, qty: 2 },
    { requested_text: "1 matcha", qty: 1, note: "khách nhắn Zalo" },
  ]);
  const so1Lines = (await as(USERS.vn,
    "select id, line_no, status, needs_review, review_reason from public.order_items where sales_order_id = $1 order by line_no",
    [so1])).rows;
  const [A, B, M] = so1Lines.map((r) => r.id);
  check("create_sales_order: 3 dòng, line_no 1..3", so1Lines.map((r) => r.line_no).join() === "1,2,3");
  check("dòng có variant → CONFIRMED", so1Lines[0].status === "CONFIRMED" && so1Lines[1].status === "CONFIRMED");
  check("dòng chưa khớp → WISHLIST + Cần xác nhận 'Chưa khớp sản phẩm'",
    so1Lines[2].status === "WISHLIST" && so1Lines[2].needs_review && so1Lines[2].review_reason === "Chưa khớp sản phẩm");
  check("% cọc NULL → mặc định 0",
    N(await val(USERS.vn, "select deposit_pct from public.sales_orders where id = $1", [so1])) === 0);
  const so2 = await createSO(USERS.vn, custY, [{ requested_text: "3 sp 50g", variant_id: prod.P3, qty: 3 }], 10);
  check("admin_jp không thêm dòng được (order.update)",
    await rejects(() => as(USERS.jp, "select public.add_order_items($1, $2::jsonb)",
      [so2, json([{ requested_text: "x", variant_id: prod.P1, qty: 1 }])])));
  const added = await val(USERS.vn, "select public.add_order_items($1, $2::jsonb)", [so2, json([
    { requested_text: "1 sp 120g", variant_id: prod.P1, qty: 1 },
    { requested_text: "1 sp 120g (dòng E)", variant_id: prod.P1, qty: 1 },
    { requested_text: "1 sp 50g (dòng F)", variant_id: prod.P3, qty: 1 },
  ])]);
  check("add_order_items trả về số dòng = 3", added === 3);
  const so2Lines = (await as(USERS.vn,
    "select id, line_no from public.order_items where sales_order_id = $1 order by line_no", [so2])).rows;
  check("add_order_items: line_no tiếp tục 2..4", so2Lines.map((r) => r.line_no).join() === "1,2,3,4");
  const [C, D, E, F] = so2Lines.map((r) => r.id);
  check("dòng thiếu nội dung và không có variant bị từ chối",
    await rejects(() => as(USERS.vn, "select public.add_order_items($1, $2::jsonb)", [so2, json([{ qty: 1 }])])));

  // ------------------------------------------------------------------ state machine
  console.log("Giai đoạn 1 · luật chuyển trạng thái:");
  const setStatus = (u, ids, status, note = null) =>
    val(u, "select public.set_order_items_status($1::uuid[], $2, $3)", [arr(ids), status, note]);
  check("WISHLIST → PURCHASED bị chặn", await rejects(() => setStatus(USERS.super, [M], "PURCHASED")));
  check("CONFIRMED → PURCHASED khi chưa có giá vốn bị chặn", await rejects(() => setStatus(USERS.super, [A], "PURCHASED")));
  check("CONFIRMED → PACKED (nhảy bước) bị chặn", await rejects(() => setStatus(USERS.jp, [A], "PACKED")));
  check("Huỷ không ghi lý do bị chặn", await rejects(() => setStatus(USERS.vn, [M], "CANCELLED")));
  check("admin_jp chuyển Hết hàng (CONFIRMED → OUT_OF_STOCK)", (await setStatus(USERS.jp, [E], "OUT_OF_STOCK")) === 1);
  check("admin_jp không chốt lại được (OUT_OF_STOCK → CONFIRMED cần order.update)",
    await rejects(() => setStatus(USERS.jp, [E], "CONFIRMED")));
  check("admin_vn chốt lại (OUT_OF_STOCK → CONFIRMED)", (await setStatus(USERS.vn, [E], "CONFIRMED", "Có hàng lại")) === 1);
  check("lịch sử trạng thái ghi kèm ghi chú",
    (await val(USERS.vn,
      "select note from public.order_item_history where order_item_id = $1 and field = 'status' order by id desc limit 1",
      [E])) === "Có hàng lại");
  check("đổi sang chính trạng thái hiện tại: 0 dòng", (await setStatus(USERS.vn, [E], "CONFIRMED")) === 0);

  // ------------------------------------------------------------------ phiếu mua
  console.log("Giai đoạn 1 · phiếu mua:");
  const purchase = (u, items) =>
    val(u, "select public.create_purchase($1, null, 'thử', $2::jsonb)", [vendor, json(items)]);
  check("admin_vn không tạo được phiếu mua",
    await rejects(() => purchase(USERS.vn, [{ order_item_id: A, unit_cost_jpy: 1980 }])));
  check("không mua được dòng WISHLIST",
    await rejects(() => purchase(USERS.jp, [{ order_item_id: M, unit_cost_jpy: 100 }])));
  check("số lượng mua khác số lượng đặt bị chặn",
    await rejects(() => purchase(USERS.jp, [{ order_item_id: B, qty: 1, unit_cost_jpy: 1000 }])));
  check("đơn giá JPY lẻ bị chặn",
    await rejects(() => purchase(USERS.jp, [{ order_item_id: A, unit_cost_jpy: 19.5 }])));
  const po1 = await purchase(USERS.jp, [
    { order_item_id: A, unit_cost_jpy: 1980 },
    { order_item_id: B, unit_cost_jpy: 1000 },
    { order_item_id: C, unit_cost_jpy: 500 },
    { order_item_id: D, unit_cost_jpy: 2000 },
  ]);
  const po1Row = await row(USERS.jp, "select po_number, fx_rate_jpy_vnd from public.purchases where id = $1", [po1]);
  check("phiếu mua snapshot tỷ giá hiện hành 170", N(po1Row?.fx_rate_jpy_vnd) === 170);
  const costs = (await as(USERS.jp, `
    select oi.id, oi.status, c.unit_cost_jpy, c.fx_rate_jpy_vnd, c.est_unit_shipping_vnd, c.est_unit_packing_vnd,
           c.markup_pct, sp.suggested_unit_price_vnd, c.vendor_id, c.purchase_date
    from public.order_items oi join public.order_item_costs c on c.order_item_id = oi.id
    left join public.v_order_item_suggested_prices sp on sp.order_item_id = oi.id
    where oi.id = any($1::uuid[])`, [arr([A, B, C, D])])).rows;
  const byId = Object.fromEntries(costs.map((r) => [r.id, r]));
  check("các dòng chuyển Đã mua", [A, B, C, D].every((id) => byId[id]?.status === "PURCHASED"));
  check("cước ước tính = 120g × 250.000 ₫/kg = 30.000", N(byId[A]?.est_unit_shipping_vnd) === 30000);
  check("đóng gói ước tính = cài đặt 10.000", N(byId[A]?.est_unit_packing_vnd) === 10000);
  check("giá gợi ý dòng A = 455.000 (ví dụ PLAN)", N(byId[A]?.suggested_unit_price_vnd) === 455000);
  check("giá gợi ý dòng B = 280.000", N(byId[B]?.suggested_unit_price_vnd) === 280000);
  check("markup theo khách (10%) → dòng C = 120.000",
    N(byId[C]?.markup_pct) === 10 && N(byId[C]?.suggested_unit_price_vnd) === 120000);
  // D thuộc khách Y (lãi 10%): ceil((340.000 + 30.000 + 10.000) × 1,1 / 5.000) × 5.000; admin vẫn báo 460.000
  check("giá gợi ý dòng D (khách Y, lãi 10%) = 420.000", N(byId[D]?.suggested_unit_price_vnd) === 420000);
  check("snapshot người bán + ngày mua", byId[A]?.vendor_id === vendor && byId[A]?.purchase_date !== null);
  check("ref_cost_jpy của biến thể = giá mua gần nhất (¥2.000)",
    N(await val(USERS.jp, "select public.variant_ref_cost($1)", [prod.P1])) === 2000);

  const po2 = await purchase(USERS.jp, [{ order_item_id: E, unit_cost_jpy: 2100 }]);
  check("admin_vn không huỷ được phiếu mua",
    await rejects(() => as(USERS.vn, "select public.cancel_purchase($1, 'x')", [po2])));
  check("huỷ phiếu mua không ghi lý do bị chặn",
    await rejects(() => as(USERS.jp, "select public.cancel_purchase($1, ' ')", [po2])));
  check("dòng còn trong phiếu mua mở không quay về Đã chốt được",
    await rejects(() => setStatus(USERS.jp, [E], "CONFIRMED")));
  await as(USERS.jp, "select public.cancel_purchase($1, 'Nhập nhầm giá')", [po2]);
  const eAfter = await row(USERS.jp, `
    select oi.status, c.unit_cost_jpy, sp.suggested_unit_price_vnd, p.status as po_status
    from public.order_items oi
    left join public.order_item_costs c on c.order_item_id = oi.id
    left join public.v_order_item_suggested_prices sp on sp.order_item_id = oi.id
    cross join public.purchases p where oi.id = $1 and p.id = $2`, [E, po2]);
  check("cancel_purchase: phiếu CANCELLED, dòng về CONFIRMED, xoá snapshot giá vốn",
    eAfter?.po_status === "CANCELLED" && eAfter?.status === "CONFIRMED"
      && eAfter?.unit_cost_jpy === null && eAfter?.suggested_unit_price_vnd === null);
  check("huỷ lại phiếu đã huỷ bị chặn",
    await rejects(() => as(USERS.jp, "select public.cancel_purchase($1, 'lần 2')", [po2])));

  // ------------------------------------------------------------------ báo giá
  console.log("Giai đoạn 1 · báo giá:");
  const queue = (await as(USERS.vn,
    "select id, days_since_purchase, suggested_unit_price_vnd from public.v_quote_queue where id = any($1::uuid[])",
    [arr([A, B, C, D, E])])).rows;
  check("v_quote_queue: 4 dòng đã mua chưa báo giá (không có dòng E đã huỷ phiếu)",
    queue.length === 4 && !queue.some((r) => r.id === E));
  check("v_quote_queue: days_since_purchase = 0", queue.every((r) => r.days_since_purchase === 0));
  const quote = (u, items) => val(u, "select public.quote_order_items($1::jsonb)", [json(items)]);
  check("admin_jp không báo giá được",
    await rejects(() => quote(USERS.jp, [{ order_item_id: A, unit_price_vnd: 455000 }])));
  check("không báo giá dòng chưa mua (E)",
    await rejects(() => quote(USERS.vn, [{ order_item_id: E, unit_price_vnd: 400000 }])));
  check("quote_order_items trả về 4", (await quote(USERS.vn, [
    { order_item_id: A, unit_price_vnd: 455000 },
    { order_item_id: B, unit_price_vnd: 280000 },
    { order_item_id: C, unit_price_vnd: 120000 },
    { order_item_id: D, unit_price_vnd: 460000 },
  ])) === 4);
  const respond = (u, ids, ok, note = null) =>
    val(u, "select public.respond_quote($1::uuid[], $2, $3)", [arr(ids), ok, note]);
  check("admin_jp không ghi nhận khách đồng ý được", await rejects(() => respond(USERS.jp, [A], true)));
  check("respond_quote ACCEPTED 3 dòng", (await respond(USERS.vn, [A, B, C], true, "khách OK qua Zalo")) === 3);
  const accA = await row(USERS.vn, "select price_status, accept_note, accepted_by from public.order_items where id = $1", [A]);
  check("ghi nhận người đồng ý + ghi chú",
    accA?.price_status === "ACCEPTED" && accA?.accept_note === "khách OK qua Zalo" && accA?.accepted_by === USERS.vn);
  check("last_price_vnd của biến thể được cập nhật (280.000)",
    N(await val(USERS.vn, "select last_price_vnd from public.v_variant_prices where variant_id = $1", [prod.P2])) === 280000);
  check("phản hồi lại dòng đã ACCEPTED bị chặn", await rejects(() => respond(USERS.vn, [A], false)));
  check("báo giá lại dòng đã ACCEPTED bị chặn",
    await rejects(() => quote(USERS.vn, [{ order_item_id: A, unit_price_vnd: 1 }])));
  const waiting = await row(USERS.vn, "select days_waiting, is_overdue from public.v_quote_waiting where id = $1", [D]);
  check("v_quote_waiting: dòng D chờ 0 ngày, chưa quá hạn", waiting?.days_waiting === 0 && waiting?.is_overdue === false);
  await sys("update public.order_items set quoted_at = now() - interval '5 days' where id = $1", [D]);
  const waiting2 = await row(USERS.vn, "select days_waiting, is_overdue from public.v_quote_waiting where id = $1", [D]);
  check("v_quote_waiting: chờ 5 ngày ≥ quote_reminder_days (3) → quá hạn",
    waiting2?.days_waiting === 5 && waiting2?.is_overdue === true);
  check("không có dòng A trong v_quote_waiting (đã đồng ý)",
    (await as(USERS.vn, "select 1 from public.v_quote_waiting where id = $1", [A])).rows.length === 0);

  // ------------------------------------------------------------------ đợt
  console.log("Giai đoạn 1 · đợt vận chuyển:");
  check("admin_vn không tạo được đợt",
    await rejects(() => as(USERS.vn, "select public.create_batch('x', $1, null)", [carrier])));
  const bt1 = await val(USERS.jp, "select public.create_batch('Đợt 1 tái hiện', $1, null)", [carrier]);
  const bt1Row = await row(USERS.jp,
    "select code, rate_per_kg, rate_currency, weight_basis, allocation_method from public.batches where id = $1", [bt1]);
  check("create_batch sao đơn giá / cách tính cân từ carrier, phân bổ từ cài đặt",
    N(bt1Row?.rate_per_kg) === 250000 && bt1Row?.rate_currency === "VND"
      && bt1Row?.weight_basis === "actual" && bt1Row?.allocation_method === "by_weight");
  const assign = (u, ids, batch) =>
    val(u, "select public.assign_items_to_batch($1::uuid[], $2)", [arr(ids), batch]);
  check("PURCHASED → PACKED khi chưa gán đợt bị chặn", await rejects(() => setStatus(USERS.jp, [A], "PACKED")));
  check("admin_vn không gán đợt được", await rejects(() => assign(USERS.vn, [A], bt1)));
  check("assign_items_to_batch trả về 4", (await assign(USERS.jp, [A, B, C, D], bt1)) === 4);
  await as(USERS.jp, "insert into public.batch_parcels (batch_id, label, weight_kg) values ($1, 'Thùng 1', 0.79)", [bt1]);
  await as(USERS.jp, "update public.batches set shipping_actual_vnd = 200000 where id = $1", [bt1]);
  await as(USERS.jp, "insert into public.batch_costs (batch_id, type, amount_vnd) values ($1, 'packing', 20000)", [bt1]);
  check("admin_vn không tính lại đợt được",
    await rejects(() => as(USERS.vn, "select public.recalculate_batch($1)", [bt1])));
  await as(USERS.jp, "select public.recalculate_batch($1)", [bt1]);
  const bt1Calc = await row(USERS.jp,
    "select chargeable_weight_kg, shipping_calculated_vnd from public.batches where id = $1", [bt1]);
  check("cân tính cước 0,79 kg; cước tính ra 197.500 ₫",
    N(bt1Calc?.chargeable_weight_kg) === 0.79 && N(bt1Calc?.shipping_calculated_vnd) === 197500);
  const alloc = (await as(USERS.jp, `
    select c.order_item_id, c.unit_shipping_vnd, c.unit_packing_vnd, c.unit_other_vnd, c.shipping_override
    from public.order_item_costs c where c.order_item_id = any($1::uuid[])`, [arr([A, B, C, D])])).rows;
  const al = Object.fromEntries(alloc.map((r) => [r.order_item_id, r]));
  check("phân bổ cước thực tế theo cân: 30.380 / 50.633 / 12.658 / 30.380 ₫/đv",
    [A, B, C, D].map((id) => N(al[id]?.unit_shipping_vnd)).join() === "30380,50633,12658,30380",
    [A, B, C, D].map((id) => al[id]?.unit_shipping_vnd).join());
  check("phân bổ đóng gói theo cân: 3.038 / 5.064 / 1.266 / 3.038 ₫/đv",
    [A, B, C, D].map((id) => N(al[id]?.unit_packing_vnd)).join() === "3038,5064,1266,3038",
    [A, B, C, D].map((id) => al[id]?.unit_packing_vnd).join());
  check("không có chi phí khác → unit_other_vnd = 0", [A, B, C, D].every((id) => N(al[id]?.unit_other_vnd) === 0));

  // Đợt 2: thiếu cân → lỗi; manual giữ dòng nhập tay
  const bt2 = await val(USERS.jp, "select public.create_batch('Đợt 2 thử', $1, null)", [carrier]);
  await assign(USERS.jp, [M], bt2);
  await as(USERS.jp, "update public.batches set shipping_actual_vnd = 100000 where id = $1", [bt2]);
  check("by_weight: dòng thiếu cân nặng → lỗi rõ ràng",
    await rejects(() => as(USERS.jp, "select public.recalculate_batch($1)", [bt2])));
  check("gỡ dòng khỏi đợt (batch NULL)", (await assign(USERS.jp, [M], null)) === 1);
  await assign(USERS.jp, [E, F], bt2);
  check("admin_vn không nhập tay chi phí được",
    await rejects(() => as(USERS.vn, "select public.set_item_actual_costs($1, 40000, 0)", [F])));
  await as(USERS.jp, "select public.set_item_actual_costs($1, 40000, 0)", [F]);
  await as(USERS.jp, "update public.batches set allocation_method = 'manual' where id = $1", [bt2]);
  await as(USERS.jp, "select public.recalculate_batch($1)", [bt2]);
  const m2 = (await as(USERS.jp, `
    select order_item_id, unit_shipping_vnd, unit_packing_vnd, shipping_override
    from public.order_item_costs where order_item_id = any($1::uuid[])`, [arr([E, F])])).rows;
  const mm = Object.fromEntries(m2.map((r) => [r.order_item_id, r]));
  check("manual: dòng nhập tay giữ nguyên (40.000, override)",
    N(mm[F]?.unit_shipping_vnd) === 40000 && mm[F]?.shipping_override === true);
  check("manual: phần còn lại 60.000 cho dòng kia, đóng gói 0",
    N(mm[E]?.unit_shipping_vnd) === 60000 && N(mm[E]?.unit_packing_vnd) === 0);

  // ------------------------------------------------------------------ gửi hàng
  console.log("Giai đoạn 1 · đóng gói / gửi / giao:");
  check("admin_jp đóng gói 4 dòng", (await setStatus(USERS.jp, [A, B, C, D], "PACKED")) === 4);
  check("không gỡ dòng Đã đóng gói khỏi đợt", await rejects(() => assign(USERS.jp, [A], null)));
  check("SHIPPED khi đợt chưa có mã vận đơn bị chặn", await rejects(() => setStatus(USERS.jp, [A], "SHIPPED")));
  await as(USERS.jp, "update public.batches set tracking_no = 'EMS-0001' where id = $1", [bt1]);
  check("admin_jp chuyển Đã chuyển", (await setStatus(USERS.jp, [A, B, C, D], "SHIPPED")) === 4);
  check("dòng đã gửi không đổi đợt được", await rejects(() => assign(USERS.jp, [A], bt2)));
  check("SHIPPED → CANCELLED bị chặn (chỉ huỷ trước khi gửi)",
    await rejects(() => setStatus(USERS.super, [A], "CANCELLED", "thử")));
  check("admin_jp không chuyển Đã về VN được", await rejects(() => setStatus(USERS.jp, [A], "ARRIVED_VN")));
  check("admin_vn chuyển Đã về VN", (await setStatus(USERS.vn, [A, B, C, D], "ARRIVED_VN")) === 4);
  check("không giao dòng khách chưa đồng ý giá (D)", await rejects(() => setStatus(USERS.vn, [D], "DELIVERED")));
  check("admin_vn giao 3 dòng", (await setStatus(USERS.vn, [A, B, C], "DELIVERED")) === 3);

  // ------------------------------------------------------------------ báo cáo đợt (số liệu kiểu Đợt 1)
  console.log("Giai đoạn 1 · báo cáo đợt (tính tay, khớp batchSummary()):");
  // A: 455.000 − (336.600 + 30.380 + 3.038)       = 84.982
  // B: 560.000 − 2 × (170.000 + 50.633 + 5.064)   = 108.606
  // C: 360.000 − 3 × (85.000 + 12.658 + 1.266)    = 63.228
  // D: QUOTED 460.000 → doanh thu dự kiến, chưa đủ dữ liệu → 1 dòng cần xác nhận
  const sum = await row(USERS.super, "select * from public.v_batch_summary where batch_id = $1", [bt1]);
  check("doanh thu = 1.375.000", N(sum?.revenue_vnd) === 1375000, sum?.revenue_vnd);
  check("doanh thu dự kiến = 460.000", N(sum?.expected_revenue_vnd) === 460000, sum?.expected_revenue_vnd);
  check("chi phí (dòng đủ dữ liệu) = 1.118.184", N(sum?.total_cost_vnd) === 1118184, sum?.total_cost_vnd);
  check("LN gộp = 256.816", N(sum?.gross_profit_vnd) === 256816, sum?.gross_profit_vnd);
  check("biên LN = 0,1868", N(sum?.margin) === 0.1868, sum?.margin);
  check("số dòng = 4, cần xác nhận = 1", N(sum?.line_count) === 4 && N(sum?.needs_review_count) === 1);
  check("v_batch_summary có cân tính cước 0,79", N(sum?.chargeable_weight_kg) === 0.79);
  const sumViewer = await row(USERS.viewer, "select revenue_vnd, total_cost_vnd, gross_profit_vnd from public.v_batch_summary where batch_id = $1", [bt1]);
  check("người thiếu quyền tài chính: thấy doanh thu, không thấy chi phí / LN",
    N(sumViewer?.revenue_vnd) === 1375000 && sumViewer?.total_cost_vnd === null && sumViewer?.gross_profit_vnd === null);

  const det = await row(USERS.vn, "select * from public.v_order_item_details where id = $1", [A]);
  check("v_order_item_details: tên SP, khách, đợt, người bán, ước tính",
    det?.product_name === "Sản phẩm thử 120g" && det?.customer_name === "Khách Đợt 1 X"
      && det?.batch_code === bt1Row?.code && det?.vendor_name === "Matsumoto Kiyoshi"
      && N(det?.est_unit_shipping_vnd) === 30000 && det?.accept_note === "khách OK qua Zalo"
      && N(det?.weight_g) === 120 && det?.order_date !== null);

  // ------------------------------------------------------------------ đóng sổ đợt
  console.log("Giai đoạn 1 · đợt CLOSED:");
  check("admin_jp không đóng sổ được (batch.close)",
    await rejects(() => as(USERS.jp, "select public.close_batch($1)", [bt1])));
  check("admin_jp không tự đặt status = CLOSED",
    await rejects(() => as(USERS.jp, "update public.batches set status = 'CLOSED' where id = $1", [bt1])));
  await as(USERS.super, "select public.close_batch($1)", [bt1]);
  check("đóng sổ lần 2 bị chặn", await rejects(() => as(USERS.super, "select public.close_batch($1)", [bt1])));
  check("không sửa được đợt đã đóng",
    await rejects(() => as(USERS.super, "update public.batches set note = 'x' where id = $1", [bt1])));
  check("không mở lại đợt đã đóng",
    await rejects(() => as(USERS.super, "update public.batches set status = 'ARRIVED' where id = $1", [bt1])));
  check("không thêm thùng vào đợt đã đóng",
    await rejects(() => as(USERS.jp, "insert into public.batch_parcels (batch_id, weight_kg) values ($1, 1)", [bt1])));
  check("không sửa chi phí đợt đã đóng",
    await rejects(() => as(USERS.super, "update public.batch_costs set amount_vnd = 1 where batch_id = $1", [bt1])));
  check("không xoá chi phí đợt đã đóng",
    await rejects(() => as(USERS.super, "delete from public.batch_costs where batch_id = $1", [bt1])));
  check("không tính lại đợt đã đóng",
    await rejects(() => as(USERS.jp, "select public.recalculate_batch($1)", [bt1])));
  check("không nhập tay chi phí dòng thuộc đợt đã đóng",
    await rejects(() => as(USERS.super, "select public.set_item_actual_costs($1, 1, 1)", [A])));
  check("không sửa trực tiếp chi phí thực tế dòng thuộc đợt đã đóng",
    await rejects(() => as(USERS.super, "update public.order_item_costs set unit_shipping_vnd = 1 where order_item_id = $1", [A])));
  check("không gán thêm dòng vào đợt đã đóng", await rejects(() => assign(USERS.jp, [E], bt1)));
  const sumAfter = await row(USERS.super, "select gross_profit_vnd, status from public.v_batch_summary where batch_id = $1", [bt1]);
  check("số liệu đợt giữ nguyên sau đóng sổ", N(sumAfter?.gross_profit_vnd) === 256816 && sumAfter?.status === "CLOSED");

  // ------------------------------------------------------------------ thanh toán & hoàn tất
  console.log("Giai đoạn 1 · thanh toán & hoàn tất đơn:");
  check("admin_vn huỷ dòng matcha (ghi lý do)", (await setStatus(USERS.vn, [M], "CANCELLED", "Khách không lấy")) === 1);
  check("lịch sử huỷ ghi lý do",
    (await val(USERS.vn,
      "select note from public.order_item_history where order_item_id = $1 and field = 'status' order by id desc limit 1",
      [M])) === "Khách không lấy");
  check("CANCELLED → CONFIRMED bị chặn", await rejects(() => setStatus(USERS.vn, [M], "CONFIRMED")));
  const pay = (u, cust, amount, kind, allocs) =>
    val(u, "select public.record_payment($1, $2, $3, 'bank_transfer', null, null, null, $4::jsonb)",
      [cust, amount, kind, json(allocs)]);
  check("admin_jp không ghi nhận thanh toán được",
    await rejects(() => pay(USERS.jp, custX, 1000, "payment", [])));
  check("phân bổ vượt số tiền bị chặn",
    await rejects(() => pay(USERS.vn, custX, 1000, "payment", [{ sales_order_id: so1, amount_vnd: 2000 }])));
  check("phân bổ vào đơn của khách khác bị chặn",
    await rejects(() => pay(USERS.vn, custX, 1000, "payment", [{ sales_order_id: so2, amount_vnd: 1000 }])));
  check("DELIVERED → COMPLETED khi chưa thanh toán đủ bị chặn",
    await rejects(() => setStatus(USERS.vn, [A], "COMPLETED")));
  await pay(USERS.vn, custX, 500000, "deposit", [{ sales_order_id: so1, amount_vnd: 500000 }]);
  check("thanh toán thiếu: đơn vẫn OPEN",
    (await val(USERS.vn, "select status from public.sales_orders where id = $1", [so1])) === "OPEN");
  const pay2 = await pay(USERS.vn, custX, 515000, "payment", [{ sales_order_id: so1, amount_vnd: 515000 }]);
  const so1After = await row(USERS.vn, `
    select so.status, array_agg(oi.status order by oi.line_no) as items
    from public.sales_orders so join public.order_items oi on oi.sales_order_id = so.id
    where so.id = $1 group by so.status`, [so1]);
  check("đủ 1.015.000: dòng đã giao → COMPLETED, đơn COMPLETED",
    so1After?.status === "COMPLETED" && so1After?.items.join() === "COMPLETED,COMPLETED,CANCELLED",
    `${so1After?.status} ${so1After?.items}`);
  const bal = await row(USERS.vn, "select * from public.v_customer_balance where customer_id = $1", [custX]);
  check("v_customer_balance X: đặt 1.015.000, đã giao 1.015.000, đã trả 1.015.000, nợ 0, 1 đơn",
    N(bal?.ordered_vnd) === 1015000 && N(bal?.delivered_vnd) === 1015000 && N(bal?.paid_vnd) === 1015000
      && N(bal?.balance_vnd) === 0 && bal?.order_count === 1, JSON.stringify(bal));
  const balY = await row(USERS.vn, "select * from public.v_customer_balance where customer_id = $1", [custY]);
  check("v_customer_balance Y: đặt 360.000 (dòng ACCEPTED), đã giao 360.000, nợ 360.000",
    N(balY?.ordered_vnd) === 360000 && N(balY?.delivered_vnd) === 360000 && N(balY?.balance_vnd) === 360000,
    JSON.stringify(balY));
  check("admin_jp xem được thanh toán (payment.read tạm thời)",
    N(await val(USERS.jp, "select count(*) from public.payments where customer_id = $1", [custX])) === 2);
  check("người thiếu payment.read không thấy thanh toán",
    N(await val(USERS.viewer, "select count(*) from public.payments")) === 0);
  check("admin_jp không huỷ thanh toán được",
    await rejects(() => as(USERS.jp, "select public.cancel_payment($1, 'x')", [pay2])));
  check("huỷ thanh toán không ghi lý do bị chặn",
    await rejects(() => as(USERS.vn, "select public.cancel_payment($1, '')", [pay2])));
  await as(USERS.vn, "select public.cancel_payment($1, 'Chuyển khoản lỗi')", [pay2]);
  const bal2 = await row(USERS.vn, "select paid_vnd, balance_vnd from public.v_customer_balance where customer_id = $1", [custX]);
  check("cancel_payment: đã trả còn 500.000, nợ 515.000",
    N(bal2?.paid_vnd) === 500000 && N(bal2?.balance_vnd) === 515000);
  check("anon không gọi được refresh_order_status",
    await rejects(() => as(null, "select public.refresh_order_status($1)", [so1])));

  // ------------------------------------------------------------------ chất lượng dữ liệu
  console.log("Giai đoạn 1 · chất lượng dữ liệu:");
  const dq = (await as(USERS.vn,
    "select id, issues from public.v_data_quality where sales_order_id = any($1::uuid[])", [arr([so1, so2])])).rows;
  const dqd = Object.fromEntries(dq.map((r) => [r.id, r.issues]));
  check("dòng D chỉ thiếu 'not_accepted'", (dqd[D] ?? []).join() === "not_accepted", (dqd[D] ?? []).join());
  check("dòng đã huỷ (matcha) không nằm trong v_data_quality", !(M in dqd));
  check("dòng đủ dữ liệu (A) không nằm trong v_data_quality", !(A in dqd));
  check("dòng E thiếu giá vốn / giá / chưa đồng ý",
    ["no_cost", "no_price", "not_accepted"].every((x) => (dqd[E] ?? []).includes(x)), (dqd[E] ?? []).join());

  // ------------------------------------------------------------------ quản trị
  console.log("Giai đoạn 1 · admin_list_users:");
  const users = (await as(USERS.super, "select * from public.admin_list_users()")).rows;
  const su = users.find((u) => u.email === "superadmin@hudixink.local");
  check("super_admin liệt kê được người dùng kèm vai trò",
    users.length === 5 && su?.role_codes.join() === "super_admin" && su?.is_active === true);
  check("có last_sign_in_at từ auth.users",
    users.find((u) => u.email === "viewer@test.local")?.last_sign_in_at instanceof Date);
  check("admin_vn không gọi được admin_list_users",
    await rejects(() => as(USERS.vn, "select * from public.admin_list_users()")));

  await hardeningChecks(db, as, rejects, {
    A, B, C, D, E, F, M, so1, so2, po1, po2, pay2, bt1, bt2, custX, custY, vendor, carrier, prod,
  });
}

/**
 * Gia cố Giai đoạn 1 (migration 20261209000400_phase1_hardening.sql): mỗi lỗ hổng do review tìm ra
 * có một kịch bản bị chặn + một đường hợp lệ vẫn chạy.
 */
async function hardeningChecks(db, as, rejects, ctx) {
  const { A, D, E, F, so1, so2, po1, po2, pay2, bt1, bt2, custX, custY, vendor, carrier, prod } = ctx;
  const arr = (ids) => `{${ids.join(",")}}`;
  const json = (v) => JSON.stringify(v);
  const sys = async (sql, params = []) => (await db.query(sql, params)).rows;
  const row = async (user, sql, params = []) => (await as(user, sql, params)).rows[0];
  const val = async (user, sql, params = []) => Object.values((await row(user, sql, params)) ?? {})[0];
  const n = async (user, sql, params = []) => (await as(user, sql, params)).rows.length;
  const N = (x) => (x === null || x === undefined ? null : Number(x));
  const eqArr = (a, b) => JSON.stringify((a ?? []).map(Number)) === JSON.stringify(b);
  const createSO = (u, cust, items, deposit = null) =>
    val(u, "select public.create_sales_order($1, null, null, 'zalo', $2, null, $3::jsonb)",
      [cust, deposit, json(items)]);
  const lines = async (so) => (await sys(
    "select id from public.order_items where sales_order_id = $1 order by line_no", [so])).map((r) => r.id);
  const setStatus = (u, ids, status, note = null) =>
    val(u, "select public.set_order_items_status($1::uuid[], $2, $3)", [arr(ids), status, note]);
  const purchase = (u, items) =>
    val(u, "select public.create_purchase($1, null, 'thử', $2::jsonb)", [vendor, json(items)]);
  const pay = (u, cust, amount, kind, allocs) =>
    val(u, "select public.record_payment($1, $2, $3, 'bank_transfer', null, null, null, $4::jsonb)",
      [cust, amount, kind, json(allocs)]);
  const orderState = async (so) => {
    const r = (await sys(`
      select so.status, array_agg(oi.status order by oi.line_no) as items
      from public.sales_orders so join public.order_items oi on oi.sales_order_id = so.id
      where so.id = $1 group by so.status`, [so]))[0];
    return `${r?.status} ${r?.items?.join()}`;
  };

  // Người dùng thử: chỉ tạo đơn; xem giá vốn nhưng không xem lợi nhuận.
  const extra = {
    creator: "00000000-0000-4000-8000-0000000000a2",
    costonly: "00000000-0000-4000-8000-0000000000a3",
  };
  for (const [id, email, role, perms] of [
    [extra.creator, "creator@test.local", "test_creator", ["order.create", "order.read", "customer.read", "product.read"]],
    [extra.costonly, "costonly@test.local", "test_costonly", ["order.read", "product.read", "finance.view_cost", "finance.view_price"]],
  ]) {
    await sys("insert into auth.users (id, email) values ($1, $2)", [id, email]);
    await sys("insert into public.roles (code, name) values ($1, $1)", [role]);
    await sys(`insert into public.role_permissions (role_id, permission_code)
               select r.id, p from public.roles r, unnest($2::text[]) p where r.code = $1`, [role, perms]);
    await sys("insert into public.user_roles (user_id, role_id) select $1, id from public.roles where code = $2", [id, role]);
  }

  // ------------------------------------------------------------------ I8 + order_is_fully_paid
  console.log("Gia cố · I8 phân bổ số nguyên, order_is_fully_paid:");
  check("I8: 2 theo [1,1,1] = [1,1,0] (hoà → dòng trước)",
    eqArr(await val(USERS.vn, "select public.allocate_amounts(2, array[1,1,1]::numeric[])"), [1, 1, 0]));
  check("I8: 100 theo [100,100,100] = [34,33,33]",
    eqArr(await val(USERS.vn, "select public.allocate_amounts(100, array[100,100,100]::numeric[])"), [34, 33, 33]));
  check("I8: tổng âm −10 theo [1,1,1] = [−4,−3,−3]",
    eqArr(await val(USERS.vn, "select public.allocate_amounts(-10, array[1,1,1]::numeric[])"), [-4, -3, -3]));
  check("I8: 1.000 theo [12000, 5000] = [706, 294] (phần dư nguyên 1.000×w mod Σw)",
    eqArr(await val(USERS.vn, "select public.allocate_amounts(1000, array[12000,5000]::numeric[])"), [706, 294]));
  check("I8: trọng số lẻ bị từ chối",
    await rejects(() => as(USERS.vn, "select public.allocate_amounts(10, array[1.5,1]::numeric[])")));
  check("nit: order_is_fully_paid cần payment.read (viewer bị chặn)",
    await rejects(() => as(USERS.viewer, "select public.order_is_fully_paid($1)", [so1])));
  check("nit: admin_vn gọi order_is_fully_paid (đơn SO1 sau khi huỷ thanh toán: chưa đủ)",
    (await val(USERS.vn, "select public.order_is_fully_paid($1)", [so1])) === false);

  // ------------------------------------------------------------------ I4 + C2
  console.log("Gia cố · I4 trạng thái đơn theo thanh toán, C2 thanh toán:");
  check("I4: sau cancel_payment, dòng COMPLETED về DELIVERED, đơn về OPEN",
    (await orderState(so1)) === "OPEN DELIVERED,DELIVERED,CANCELLED", await orderState(so1));
  const pay3 = await pay(USERS.vn, custX, 515000, "payment", [{ sales_order_id: so1, amount_vnd: 515000 }]);
  check("I4: thanh toán lại đủ → COMPLETED", (await orderState(so1)) === "COMPLETED COMPLETED,COMPLETED,CANCELLED");
  check("I4: client không tự mở lại dòng COMPLETED → DELIVERED",
    await rejects(() => as(USERS.super, "update public.order_items set status = 'DELIVERED' where id = $1", [A])));
  await pay(USERS.vn, custX, 10000, "refund", [{ sales_order_id: so1, amount_vnd: 10000 }]);
  check("I4: hoàn tiền 10.000 → không còn đủ → DELIVERED / OPEN",
    (await orderState(so1)) === "OPEN DELIVERED,DELIVERED,CANCELLED", await orderState(so1));

  check("C2: không sửa số tiền thanh toán",
    await rejects(() => as(USERS.vn, "update public.payments set amount_vnd = 1 where id = $1", [pay3])));
  check("C2: không đổi khách của thanh toán",
    await rejects(() => as(USERS.vn, "update public.payments set customer_id = $2 where id = $1", [pay3, custY])));
  check("C2: không đổi loại thanh toán",
    await rejects(() => as(USERS.vn, "update public.payments set kind = 'deposit' where id = $1", [pay3])));
  check("C2: thanh toán đã huỷ không sửa được (ghi chú)",
    await rejects(() => as(USERS.vn, "update public.payments set note = 'x' where id = $1", [pay2])));
  check("C2: không mở lại thanh toán đã huỷ (CANCELLED → POSTED)",
    await rejects(() => as(USERS.super, "update public.payments set status = 'POSTED' where id = $1", [pay2])));
  check("C2: không tạo thanh toán ở trạng thái CANCELLED",
    await rejects(() => as(USERS.vn,
      "insert into public.payments (customer_id, amount_vnd, status) values ($1, 1000, 'CANCELLED')", [custX])));
  check("C2: sửa ghi chú / tham chiếu thanh toán đang POSTED vẫn được",
    (await n(USERS.vn, "update public.payments set reference = 'CK-1' where id = $1 returning id", [pay3])) === 1);
  check("C2: không xoá được thanh toán",
    (await n(USERS.super, "delete from public.payments where id = $1 returning id", [pay3])) === 0);
  check("C2: không xoá được phân bổ (bỏ policy for all)",
    (await n(USERS.super, "delete from public.payment_allocations where payment_id = $1 returning payment_id", [pay3])) === 0);
  check("C2: không sửa được phân bổ",
    (await n(USERS.super, "update public.payment_allocations set amount_vnd = 1 where payment_id = $1 returning payment_id", [pay3])) === 0);
  const payFree = await pay(USERS.vn, custX, 50000, "payment", []);
  const alloc = (u, p, so, amt) =>
    as(u, "insert into public.payment_allocations (payment_id, sales_order_id, amount_vnd) values ($1, $2, $3)", [p, so, amt]);
  check("C2: phân bổ thẳng vào đơn của khách khác bị chặn", await rejects(() => alloc(USERS.vn, payFree, so2, 1000)));
  check("C2: phân bổ thẳng vượt số tiền bị chặn", await rejects(() => alloc(USERS.vn, payFree, so1, 60000)));
  check("C2: phân bổ thanh toán đã huỷ bị chặn", await rejects(() => alloc(USERS.vn, pay2, so1, 1000)));
  await alloc(USERS.vn, payFree, so1, 10000);
  check("C2 + I4: phân bổ thẳng hợp lệ → trigger hoàn tất đơn",
    (await orderState(so1)) === "COMPLETED COMPLETED,COMPLETED,CANCELLED", await orderState(so1));
  check("C2: Σ phân bổ cộng dồn vượt số tiền bị chặn (10.000 + 45.000 > 50.000)",
    await rejects(() => alloc(USERS.vn, payFree, so1, 45000)));
  check("C2: client chuyển POSTED → CANCELLED thẳng bảng được",
    (await n(USERS.vn, "update public.payments set status = 'CANCELLED' where id = $1 returning id", [payFree])) === 1);
  check("C2 + I4: huỷ thẳng bảng cũng cập nhật lại đơn (OPEN)",
    (await orderState(so1)) === "OPEN DELIVERED,DELIVERED,CANCELLED", await orderState(so1));

  // ------------------------------------------------------------------ C1 / I1 / I2 / I3 / I7
  console.log("Gia cố · C1 giá vốn, I1 dòng đơn, I2 PURCHASED, I3 không xoá, I7 phiếu mua:");
  const so3 = await createSO(USERS.vn, custX, [
    { requested_text: "G", variant_id: prod.P1, qty: 1 },
    { requested_text: "H", variant_id: prod.P2, qty: 1 },
    { requested_text: "K", variant_id: prod.P3, qty: 2 },
  ]);
  const [G, H, K] = await lines(so3);
  check("C1: không chèn thẳng giá vốn (kể cả có purchase.write)",
    await rejects(() => as(USERS.jp,
      "insert into public.order_item_costs (order_item_id, unit_cost_jpy, fx_rate_jpy_vnd) values ($1, 1, 170)", [K])));
  const po3 = await purchase(USERS.jp, [{ order_item_id: G, unit_cost_jpy: 1000 }, { order_item_id: H, unit_cost_jpy: 2000 }]);
  check("C1: create_purchase vẫn ghi snapshot giá vốn",
    N(await val(USERS.jp, "select unit_cost_jpy from public.order_item_costs where order_item_id = $1", [G])) === 1000);
  check("C1: purchase.write không sửa thẳng unit_cost_jpy",
    await rejects(() => as(USERS.jp, "update public.order_item_costs set unit_cost_jpy = 1 where order_item_id = $1", [G])));
  check("C1: không sửa thẳng vendor_id / purchase_date",
    await rejects(() => as(USERS.jp, "update public.order_item_costs set vendor_id = null where order_item_id = $1", [G]))
      && await rejects(() => as(USERS.jp, "update public.order_item_costs set purchase_date = '2000-01-01' where order_item_id = $1", [G])));
  await sys("update public.app_settings set value = '175' where key = 'fx_rate_jpy_vnd'");
  check("C1: bỏ nhánh '= tỷ giá hiện hành': đặt tỷ giá 175 (= hiện hành) bị chặn, kể cả super_admin",
    await rejects(() => as(USERS.super, "update public.order_item_costs set fx_rate_jpy_vnd = 175 where order_item_id = $1", [G])));
  await sys("update public.app_settings set value = '170' where key = 'fx_rate_jpy_vnd'");
  check("C1: ước tính sửa được khi dòng chưa thuộc đợt đóng sổ",
    (await n(USERS.vn, "update public.order_item_costs set est_unit_shipping_vnd = 25000 where order_item_id = $1 returning order_item_id", [G])) === 1);
  check("C1: ước tính / % lãi của dòng thuộc đợt CLOSED không sửa được",
    await rejects(() => as(USERS.vn, "update public.order_item_costs set est_unit_shipping_vnd = 1 where order_item_id = $1", [A]))
      && await rejects(() => as(USERS.vn, "update public.order_item_costs set markup_pct = 1 where order_item_id = $1", [A])));

  check("I1: không đổi SL dòng đã mua",
    await rejects(() => as(USERS.vn, "update public.order_items set qty = 2 where id = $1", [G])));
  check("I1: không đổi sản phẩm dòng đã mua",
    await rejects(() => as(USERS.vn, "update public.order_items set variant_id = $2 where id = $1", [G, prod.P3])));
  check("I1: không chuyển dòng đã mua sang đơn khác",
    await rejects(() => as(USERS.vn, "update public.order_items set sales_order_id = $2 where id = $1", [G, so2])));
  check("I1: dòng đã mua vẫn đánh dấu Cần xác nhận được",
    (await n(USERS.vn, "update public.order_items set needs_review = true, review_reason = 'Kiểm lại' where id = $1 returning id", [G])) === 1);
  check("I1: dòng CONFIRMED sửa SL / sản phẩm / ghi chú được",
    (await n(USERS.vn, "update public.order_items set qty = 3, variant_id = $2, note = 'n' where id = $1 returning id", [K, prod.P1])) === 1);
  const hist = (await sys(
    "select field, old_value, new_value from public.order_item_history where order_item_id = $1 order by id", [K]));
  check("I1: lịch sử ghi đổi qty và variant_id",
    hist.some((h) => h.field === "qty" && N(h.old_value) === 2 && N(h.new_value) === 3)
      && hist.some((h) => h.field === "variant_id" && h.old_value === prod.P3 && h.new_value === prod.P1),
    JSON.stringify(hist));
  check("I1: báo giá lại dòng thuộc đợt CLOSED (D) bị chặn",
    await rejects(() => as(USERS.vn, "select public.quote_order_items($1::jsonb)", [json([{ order_item_id: D, unit_price_vnd: 1 }])])));
  check("I1: ghi nhận khách đồng ý dòng thuộc đợt CLOSED (D) bị chặn",
    await rejects(() => as(USERS.vn, "select public.respond_quote($1::uuid[], true, null)", [arr([D])])));

  await sys(`insert into public.order_item_costs (order_item_id, unit_cost_jpy, fx_rate_jpy_vnd)
             values ($1, 500, 170)`, [K]);
  check("I2: có giá vốn nhưng không có phiếu mua mở → không chuyển Đã mua được",
    await rejects(() => setStatus(USERS.jp, [K], "PURCHASED"))
      && await rejects(() => as(USERS.jp, "update public.order_items set status = 'PURCHASED' where id = $1", [K])));
  await sys("delete from public.order_item_costs where order_item_id = $1", [K]);

  check("I3: không xoá được dòng phiếu mua",
    (await n(USERS.jp, "delete from public.purchase_items where purchase_id = $1 returning id", [po3])) === 0);
  check("I3: không chèn thẳng dòng phiếu mua (chỉ create_purchase)",
    await rejects(() => as(USERS.jp,
      "insert into public.purchase_items (purchase_id, order_item_id, qty, unit_cost_jpy) values ($1, $2, 3, 1)", [po3, K])));
  check("I3: không mở lại phiếu mua đã huỷ",
    await rejects(() => as(USERS.jp, "update public.purchases set status = 'OPEN' where id = $1", [po2])));
  check("I3: không đổi người bán / ngày mua của phiếu",
    await rejects(() => as(USERS.jp, "update public.purchases set purchase_date = '2000-01-01' where id = $1", [po3])));
  check("I3: sửa ghi chú phiếu mua vẫn được",
    (await n(USERS.jp, "update public.purchases set note = 'ghi chú' where id = $1 returning id", [po3])) === 1);

  check("I7: mua lại dòng đã PURCHASED bị chặn (không tính là thành công)",
    await rejects(() => purchase(USERS.jp, [{ order_item_id: G, unit_cost_jpy: 1000 }])));
  check("nit: huỷ phiếu mua có dòng đã đóng gói / gửi bị chặn",
    await rejects(() => as(USERS.jp, "select public.cancel_purchase($1, 'x')", [po1])));
  await as(USERS.jp, "select public.cancel_purchase($1, 'Mua nhầm')", [po3]);
  const gAfter = await row(USERS.jp, `
    select oi.status, c.unit_cost_jpy from public.order_items oi
    left join public.order_item_costs c on c.order_item_id = oi.id where oi.id = $1`, [G]);
  check("nit: cancel_purchase hợp lệ vẫn chạy (dòng về CONFIRMED, xoá snapshot)",
    gAfter?.status === "CONFIRMED" && gAfter?.unit_cost_jpy === null, JSON.stringify(gAfter));

  // ------------------------------------------------------------------ đợt
  console.log("Gia cố · I3 / nit đợt:");
  check("I3: không xoá được đợt (dùng CANCELLED)",
    (await n(USERS.super, "delete from public.batches where id = $1 returning id", [bt2])) === 0);
  check("nit: admin_jp (thiếu batch.close) không tạo đợt CLOSED / SHIPPED sẵn",
    await rejects(() => as(USERS.jp, "insert into public.batches (name, status) values ('x', 'CLOSED')"))
      && await rejects(() => as(USERS.jp, "insert into public.batches (name, status) values ('x', 'SHIPPED')")));
  check("nit: không tự đặt tỷ giá đợt khi tạo",
    await rejects(() => as(USERS.jp, "insert into public.batches (name, fx_rate_jpy_vnd) values ('x', 170)")));
  check("nit: không sửa thẳng tỷ giá / cước tính ra của đợt",
    await rejects(() => as(USERS.jp, "update public.batches set fx_rate_jpy_vnd = 1 where id = $1", [bt2]))
      && await rejects(() => as(USERS.jp, "update public.batches set shipping_calculated_vnd = 1 where id = $1", [bt2])));
  const bt3 = await val(USERS.jp, "select public.create_batch('Đợt 3 JPY', $1, null)", [carrier]);
  check("đợt: sửa thông tin + COLLECTING → SHIPPED → ARRIVED thẳng bảng vẫn được",
    (await n(USERS.jp, `update public.batches set name = 'Đợt 3', tracking_no = 'T-3', rate_currency = 'JPY',
       rate_per_kg = 2000, min_fee = null, weight_basis = 'actual', allocation_method = 'by_qty',
       shipping_actual_vnd = 100000, status = 'SHIPPED', ship_date = current_date where id = $1 returning id`, [bt3])) === 1
      && (await n(USERS.jp, "update public.batches set status = 'ARRIVED' where id = $1 returning id", [bt3])) === 1);
  const parcel = await val(USERS.jp,
    "insert into public.batch_parcels (batch_id, weight_kg) values ($1, 1.5) returning id", [bt3]);
  check("đợt chưa đóng: sửa / xoá thùng được",
    (await n(USERS.jp, "update public.batch_parcels set weight_kg = 2 where id = $1 returning id", [parcel])) === 1
      && (await n(USERS.jp, "delete from public.batch_parcels where id = $1 returning id", [parcel])) === 1);
  await as(USERS.jp, "insert into public.batch_parcels (batch_id, weight_kg) values ($1, 1.5)", [bt3]);
  const cost = await val(USERS.jp,
    "insert into public.batch_costs (batch_id, type, amount_vnd) values ($1, 'other', 5) returning id", [bt3]);
  check("đợt chưa đóng: sửa / xoá chi phí được",
    (await n(USERS.jp, "update public.batch_costs set amount_vnd = 6 where id = $1 returning id", [cost])) === 1
      && (await n(USERS.jp, "delete from public.batch_costs where id = $1 returning id", [cost])) === 1);
  await as(USERS.jp, "select public.recalculate_batch($1)", [bt3]);
  const b3 = await row(USERS.jp, "select fx_rate_jpy_vnd, shipping_calculated_vnd from public.batches where id = $1", [bt3]);
  check("nit: recalculate_batch (RPC) vẫn ghi tỷ giá đợt JPY: 1,5 kg × ¥2.000 × 170 = 510.000 ₫",
    N(b3?.fx_rate_jpy_vnd) === 170 && N(b3?.shipping_calculated_vnd) === 510000, JSON.stringify(b3));
  const s3 = await row(USERS.jp, "select created_at, ship_date from public.v_batch_summary where batch_id = $1", [bt3]);
  check("v_batch_summary có created_at, ship_date", s3?.created_at instanceof Date && s3?.ship_date instanceof Date);

  await as(USERS.jp, "insert into public.batch_costs (batch_id, type, amount_vnd) values ($1, 'other', 1000)", [bt2]);
  await as(USERS.jp, "select public.recalculate_batch($1)", [bt2]);
  const m = Object.fromEntries((await sys(
    "select order_item_id, unit_shipping_vnd, unit_other_vnd, shipping_override from public.order_item_costs where order_item_id = any($1::uuid[])",
    [arr([E, F])])).map((r) => [r.order_item_id, r]));
  check("nit manual: chi phí khác 1.000 chia theo cân cho mọi dòng, kể cả dòng nhập tay (E 706 / F 294)",
    N(m[E]?.unit_other_vnd) === 706 && N(m[F]?.unit_other_vnd) === 294, JSON.stringify(m));
  check("nit manual: dòng nhập tay giữ cước 40.000 + cờ override; dòng kia 60.000",
    N(m[F]?.unit_shipping_vnd) === 40000 && m[F]?.shipping_override === true && N(m[E]?.unit_shipping_vnd) === 60000);

  // ------------------------------------------------------------------ I5 + đơn hàng
  console.log("Gia cố · I5 thêm dòng, trạng thái đơn:");
  const so4 = await createSO(extra.creator, custX, [{ requested_text: "x", variant_id: prod.P1, qty: 1 }]);
  check("I5: người chỉ có order.create vẫn tạo đơn kèm dòng qua RPC", (await lines(so4)).length === 1);
  const insertLine = (u, so, lineNo) =>
    as(u, `insert into public.order_items (sales_order_id, line_no, requested_text, variant_id, status)
           values ($1, $2, 'thêm', $3, 'CONFIRMED') returning id`, [so, lineNo, prod.P1]);
  check("I5: người chỉ có order.create không thêm dòng vào đơn có sẵn",
    await rejects(() => insertLine(extra.creator, so4, 2)));
  check("I5: admin_vn (order.update) thêm dòng thẳng vào đơn đang mở", (await insertLine(USERS.vn, so4, 2)).rows.length === 1);
  const so5 = await createSO(USERS.vn, custX, [{ requested_text: "y", variant_id: prod.P1, qty: 1 }]);
  await setStatus(USERS.vn, await lines(so5), "CANCELLED", "Khách huỷ");
  check("đơn có mọi dòng huỷ → CANCELLED", (await orderState(so5)) === "CANCELLED CANCELLED");
  check("I5: không thêm dòng vào đơn đã huỷ (thẳng bảng / add_order_items)",
    await rejects(() => insertLine(USERS.vn, so5, 2))
      && await rejects(() => as(USERS.vn, "select public.add_order_items($1, $2::jsonb)",
        [so5, json([{ requested_text: "z", variant_id: prod.P1, qty: 1 }])])));
  const so6 = await createSO(USERS.vn, custX, [
    { requested_text: "r", variant_id: prod.P1, qty: 1 },
    { requested_text: "c", variant_id: prod.P3, qty: 1 },
  ]);
  const [R6, C6] = await lines(so6);
  await sys("update public.order_items set status = 'RETURNED' where id = $1", [R6]);
  await setStatus(USERS.vn, [C6], "CANCELLED", "Khách huỷ");
  check("nit: đơn chỉ còn dòng CANCELLED / RETURNED → CANCELLED",
    (await orderState(so6)) === "CANCELLED RETURNED,CANCELLED", await orderState(so6));

  check("đơn: client không tự đặt trạng thái COMPLETED",
    await rejects(() => as(USERS.vn, "update public.sales_orders set status = 'COMPLETED' where id = $1", [so4])));
  check("đơn: không huỷ header khi còn dòng hoạt động",
    await rejects(() => as(USERS.vn, "update public.sales_orders set status = 'CANCELLED' where id = $1", [so4])));
  check("đơn: không mở lại đơn đã huỷ",
    await rejects(() => as(USERS.super, "update public.sales_orders set status = 'OPEN' where id = $1", [so5])));
  const addrY = (await sys(
    "insert into public.customer_addresses (customer_id, address) values ($1, 'HN') returning id", [custY]))[0].id;
  check("đơn: địa chỉ của khách khác bị chặn",
    await rejects(() => as(USERS.vn, "update public.sales_orders set address_id = $2 where id = $1", [so4, addrY])));
  check("đơn: sửa kênh / % cọc / ghi chú vẫn được",
    (await n(USERS.vn, "update public.sales_orders set channel = 'facebook', deposit_pct = 30, note = 'n' where id = $1 returning id", [so4])) === 1);
  check("đơn: không đổi khách khi đơn đã có thanh toán",
    await rejects(() => as(USERS.vn, "update public.sales_orders set customer_id = $2 where id = $1", [so1, custY])));

  // ------------------------------------------------------------------ I6 + cọc
  console.log("Gia cố · I6 chi phí tổng hợp, cọc còn thiếu:");
  const fin = await row(extra.costonly,
    "select unit_cost_vnd, total_cost_vnd, gross_profit_vnd from public.v_order_item_financials where id = $1", [A]);
  check("I6: có finance.view_cost nhưng thiếu view_profit: thấy giá vốn, total_cost_vnd = NULL",
    N(fin?.unit_cost_vnd) === 336600 && fin?.total_cost_vnd === null && fin?.gross_profit_vnd === null, JSON.stringify(fin));
  const det = await row(extra.costonly, "select total_cost_vnd from public.v_order_item_details where id = $1", [A]);
  const bs = await row(extra.costonly, "select total_cost_vnd, revenue_vnd from public.v_batch_summary where batch_id = $1", [bt1]);
  check("I6: v_order_item_details / v_batch_summary cũng NULL total_cost_vnd",
    det && det.total_cost_vnd === null && bs?.total_cost_vnd === null && N(bs?.revenue_vnd) === 1375000);
  check("I6: super_admin vẫn thấy total_cost_vnd của đợt",
    N(await val(USERS.super, "select total_cost_vnd from public.v_batch_summary where batch_id = $1", [bt1])) === 1118184);

  const dep = await row(USERS.vn,
    "select deposit_required_vnd, deposit_received_vnd, deposit_shortfall_vnd from public.v_sales_order_summary where id = $1", [so2]);
  check("v_sales_order_summary: cọc 10% × 820.000 = 82.000, đã nhận 0 → thiếu 82.000",
    N(dep?.deposit_required_vnd) === 82000 && N(dep?.deposit_received_vnd) === 0 && N(dep?.deposit_shortfall_vnd) === 82000,
    JSON.stringify(dep));
  await pay(USERS.vn, custY, 100000, "deposit", [{ sales_order_id: so2, amount_vnd: 100000 }]);
  check("v_sales_order_summary: cọc nhận 100.000 > yêu cầu → thiếu 0 (không âm)",
    N(await val(USERS.vn, "select deposit_shortfall_vnd from public.v_sales_order_summary where id = $1", [so2])) === 0);

  // ------------------------------------------------------------------ I6: giá vốn tham khảo
  console.log("Gia cố · I6 giá vốn tham khảo theo cột:");
  check("I6: không ai SELECT thẳng được product_variants.ref_cost_jpy (kể cả Super Admin)",
    (await rejects(() => as(USERS.super, "select ref_cost_jpy from public.product_variants limit 1")))
      && (await rejects(() => as(extra.creator, "select * from public.product_variants limit 1"))));
  check("I6: các cột khác của biến thể vẫn đọc được",
    (await n(extra.creator, "select id, label, weight_g from public.product_variants where id = $1", [prod.P1])) === 1);
  check("I6: variant_ref_cost() trả giá vốn khi có finance.view_cost",
    (await val(USERS.jp, "select public.variant_ref_cost($1)", [prod.P1])) != null);
  check("I6: variant_ref_cost() trả NULL khi thiếu finance.view_cost",
    (await val(extra.creator, "select public.variant_ref_cost($1)", [prod.P1])) == null);
  const sv = await row(extra.creator, "select ref_cost_jpy from public.search_variants('P1', 50) limit 1");
  check("I6: search_variants vẫn chạy, ẩn giá vốn khi thiếu quyền", sv == null || sv.ref_cost_jpy == null, JSON.stringify(sv));
  check("I6: product.write vẫn cập nhật được ref_cost_jpy",
    (await n(USERS.jp, "update public.product_variants set ref_cost_jpy = 2000 where id = $1 returning id", [prod.P1])) === 1);
}

/**
 * Giai đoạn 2 · Công nợ theo khách + VietQR (migration 20261210000100_receivables.sql):
 * cài đặt tài khoản nhận tiền, v_customer_ledger (bất biến với v_customer_balance), FIFO nợ cũ nhất.
 */
async function receivablesChecks(db, as, rejects) {
  const json = (v) => JSON.stringify(v);
  const sys = async (sql, params = []) => (await db.query(sql, params)).rows;
  const row = async (user, sql, params = []) => (await as(user, sql, params)).rows[0];
  const val = async (user, sql, params = []) => Object.values((await row(user, sql, params)) ?? {})[0];
  const n = async (user, sql, params = []) => (await as(user, sql, params)).rows.length;
  const N = (x) => (x === null || x === undefined ? null : Number(x));

  // ------------------------------------------------------------------ cài đặt VietQR
  console.log("Giai đoạn 2 · cài đặt VietQR:");
  const qs = Object.fromEntries((await sys(
    `select key, value from public.app_settings
     where key in ('bank_bin', 'bank_account_no', 'bank_account_name', 'payment_content_prefix')`,
  )).map((r) => [r.key, r.value]));
  check("4 khoá VietQR: tài khoản để trống (null), tiền tố mặc định 'HDX'",
    Object.keys(qs).length === 4 && qs.bank_bin === null && qs.bank_account_no === null
      && qs.bank_account_name === null && qs.payment_content_prefix === "HDX", json(qs));
  check("mọi người đăng nhập đọc được cài đặt VietQR",
    (await n(USERS.jp, "select 1 from public.app_settings where key like 'bank_%'")) === 3);
  const setBin = (u, v) =>
    n(u, "update public.app_settings set value = $1::jsonb where key = 'bank_bin' returning key", [json(v)]);
  check("admin_jp (chỉ settings.fx) không sửa được bank_bin", (await setBin(USERS.jp, "970436")) === 0);
  check("admin_vn không sửa được bank_bin", (await setBin(USERS.vn, "970436")) === 0);
  check("admin_jp không sửa được tiền tố nội dung",
    (await n(USERS.jp, "update public.app_settings set value = '\"ABC\"' where key = 'payment_content_prefix' returning key")) === 0);
  check("admin_vn không thêm được khoá cài đặt mới",
    await rejects(() => as(USERS.vn, "insert into public.app_settings (key, value) values ('bank_x', 'null')")));
  check("super_admin sửa được bank_bin", (await setBin(USERS.super, "970436")) === 1);
  const bh = (await sys(
    "select old_value, new_value, changed_by from public.app_settings_history where key = 'bank_bin' order by id desc limit 1"))[0];
  check("lịch sử ghi thay đổi bank_bin kèm người sửa",
    bh?.old_value === null && bh?.new_value === "970436" && bh?.changed_by === USERS.super, json(bh));
  check("BIN không đủ 6 chữ số bị từ chối", await rejects(() => setBin(USERS.super, "97043")));
  check("BIN kiểu số (không phải chuỗi) bị từ chối", await rejects(() =>
    as(USERS.super, "update public.app_settings set value = '970436' where key = 'bank_bin'")));
  check("tên chủ tài khoản có dấu bị từ chối", await rejects(() =>
    as(USERS.super, "update public.app_settings set value = '\"Nguyễn Văn A\"' where key = 'bank_account_name'")));
  check("tên chủ tài khoản IN HOA không dấu hợp lệ",
    (await n(USERS.super, "update public.app_settings set value = '\"NGUYEN VAN A\"' where key = 'bank_account_name' returning key")) === 1);
  check("super_admin đặt lại bank_bin = null được", (await setBin(USERS.super, null)) === 1);
  check("super_admin xoá bank_bin bằng chuỗi rỗng được (cách app lưu khi xoá)", (await setBin(USERS.super, "")) === 1);
  check("tiền tố rỗng bị từ chối", await rejects(() =>
    as(USERS.super, "update public.app_settings set value = '\"\"' where key = 'payment_content_prefix'")));
  check("bank_bin đặt lại null", (await setBin(USERS.super, null)) === 1);
  await sys("update public.app_settings set value = 'null' where key = 'bank_account_name'");

  // ------------------------------------------------------------------ dữ liệu: khách R
  // Dòng đơn tạo qua RPC; giao hàng dựng trong ngữ cảnh tin cậy (tắt guard dòng đơn) để chủ động
  // mốc thời gian giao. Trigger ghi lịch sử vẫn chạy.
  const custR = (await sys("insert into public.customers (name) values ('Khách công nợ R') returning id"))[0].id;
  const variant = async (name) => (await sys(
    `select v.id from public.product_variants v join public.products p on p.id = v.product_id
     where p.name_vi = $1 limit 1`, [name]))[0].id;
  const P1 = await variant("Sản phẩm thử 120g");
  const P2 = await variant("Sản phẩm thử 200g");
  const P3 = await variant("Sản phẩm thử 50g");
  const createSO = (items) =>
    val(USERS.vn, "select public.create_sales_order($1, null, null, 'zalo', null, null, $2::jsonb)", [custR, json(items)]);
  const pay = (amount, kind, paidAt, allocs, ref = null) =>
    val(USERS.vn, "select public.record_payment($1, $2, $3, 'bank_transfer', $4::timestamptz, $5, null, $6::jsonb)",
      [custR, amount, kind, paidAt, ref, json(allocs)]);
  const ledgerOf = async (u) => (await as(u,
    "select * from public.v_customer_ledger where customer_id = $1 order by entry_at, kind", [custR])).rows;
  const balanceOf = (u = USERS.vn) =>
    row(u, "select * from public.v_customer_balance where customer_id = $1", [custR]);
  const isAt = async (u, sql, ts) =>
    (await val(u, `select (${sql}) = $2::timestamptz from public.v_customer_balance where customer_id = $1`, [custR, ts])) === true;

  console.log("Giai đoạn 2 · sổ công nợ (v_customer_ledger):");
  const so1 = await createSO([
    { requested_text: "R1 dòng 1", variant_id: P1, qty: 2 },
    { requested_text: "R1 dòng 2", variant_id: P2, qty: 1 },
    { requested_text: "R1 dòng 3 (huỷ)", variant_id: P3, qty: 1 },
  ]);
  const so2 = await createSO([
    { requested_text: "R2 dòng 1", variant_id: P1, qty: 1 },
    { requested_text: "R2 dòng 2 (không có lịch sử)", variant_id: P2, qty: 1 },
  ]);
  const ids = async (so) => (await sys(
    "select id from public.order_items where sales_order_id = $1 order by line_no", [so])).map((r) => r.id);
  const [L1, L2, L3] = await ids(so1);
  const [L4, L5] = await ids(so2);

  // Cọc trước khi giao: công nợ âm.
  await pay(100000, "deposit", "2026-11-01T00:00:00Z", [{ sales_order_id: so1, amount_vnd: 100000 }], "CK cọc");
  const b0 = await balanceOf();
  check("cọc trước khi giao: nợ −100.000, chưa có lần giao, oldest_unpaid NULL",
    N(b0?.balance_vnd) === -100000 && b0?.last_delivery_at === null && b0?.oldest_unpaid_delivery_at === null,
    json(b0));
  check("cọc trước khi giao: sổ có 1 dòng Có 100.000 gắn đơn R1",
    await (async () => {
      const l = await ledgerOf(USERS.vn);
      return l.length === 1 && l[0].kind === "deposit" && N(l[0].credit_vnd) === 100000 && N(l[0].debit_vnd) === 0
        && l[0].sales_order_id === so1 && /^SO-/.test(l[0].so_number ?? "") && l[0].description === "CK cọc";
    })());

  await sys("alter table public.order_items disable trigger b_guard");
  try {
    const deliver = async (id, price, at) => {
      await sys("update public.order_items set price_status = 'ACCEPTED', unit_price_vnd = $2 where id = $1", [id, price]);
      await sys("update public.order_items set status = 'DELIVERED' where id = $1", [id]);
      if (at) {
        await sys(`update public.order_item_history set changed_at = $2::timestamptz
                   where order_item_id = $1 and field = 'status' and new_value = 'DELIVERED'`, [id, at]);
      } else {
        await sys("delete from public.order_item_history where order_item_id = $1", [id]);
      }
    };
    await deliver(L1, 150000, "2026-11-05T00:00:00Z"); // 2 × 150.000 = 300.000
    await deliver(L2, 200000, "2026-11-10T00:00:00Z"); // 200.000
    await deliver(L4, 120000, "2026-11-15T00:00:00Z"); // 120.000
    await deliver(L5, 30000, null); // 30.000, entry_at = updated_at
    // Dòng đã đồng ý giá nhưng huỷ: không vào công nợ.
    await sys("update public.order_items set price_status = 'ACCEPTED', unit_price_vnd = 50000, status = 'CANCELLED' where id = $1", [L3]);
  } finally {
    await sys("alter table public.order_items enable trigger b_guard");
  }

  await pay(250000, "payment", "2026-11-12T00:00:00Z",
    [{ sales_order_id: so1, amount_vnd: 150000 }, { sales_order_id: so2, amount_vnd: 100000 }]);
  const cancelled = await pay(999000, "payment", "2026-11-25T00:00:00Z", []);
  await as(USERS.vn, "select public.cancel_payment($1, 'Ghi nhầm')", [cancelled]);
  await pay(20000, "refund", "2026-11-20T00:00:00Z", []);

  const led = await ledgerOf(USERS.vn);
  const byRef = Object.fromEntries(led.map((r) => [r.ref_id, r]));
  check("sổ R: 4 lần giao + cọc + thanh toán + hoàn tiền = 7 dòng (bỏ dòng huỷ, thanh toán huỷ)",
    led.length === 7 && !(L3 in byRef) && !(cancelled in byRef),
    led.map((r) => `${r.kind}:${N(r.debit_vnd)}/${N(r.credit_vnd)}`).join(" "));
  check("dòng giao: Nợ = SL × giá (2 × 150.000), có số đơn / dòng / tên sản phẩm",
    N(byRef[L1]?.debit_vnd) === 300000 && N(byRef[L1]?.credit_vnd) === 0 && N(byRef[L1]?.qty) === 2
      && byRef[L1]?.line_no === 1 && byRef[L1]?.sales_order_id === so1
      && byRef[L1]?.description === "Sản phẩm thử 120g" && byRef[L1]?.method === null,
    json(byRef[L1]));
  check("dòng giao: entry_at = lần đầu chuyển DELIVERED trong lịch sử",
    await val(USERS.vn, "select entry_at = '2026-11-05T00:00:00Z'::timestamptz from public.v_customer_ledger where ref_id = $1", [L1]));
  check("dòng giao không có lịch sử: entry_at = order_items.updated_at",
    await val(USERS.vn, `select l.entry_at = oi.updated_at from public.v_customer_ledger l
                         join public.order_items oi on oi.id = l.ref_id where l.ref_id = $1`, [L5]));
  const split = led.find((r) => r.kind === "payment");
  check("thanh toán phân bổ 2 đơn: sales_order_id / so_number NULL, mô tả = phương thức",
    split && split.sales_order_id === null && split.so_number === null && N(split.credit_vnd) === 250000
      && split.description === "Chuyển khoản" && split.method === "bank_transfer", json(split));
  const refund = led.find((r) => r.kind === "refund");
  check("hoàn tiền ghi Nợ 20.000", refund && N(refund.debit_vnd) === 20000 && N(refund.credit_vnd) === 0, json(refund));

  const b = await balanceOf();
  check("v_customer_balance R: giao 650.000, đã trả 330.000, nợ 320.000",
    N(b?.delivered_vnd) === 650000 && N(b?.paid_vnd) === 330000 && N(b?.balance_vnd) === 320000, json(b));
  const sum = led.reduce((s, r) => s + N(r.debit_vnd) - N(r.credit_vnd), 0);
  check("bất biến R: Σ(Nợ − Có) sổ = balance_vnd", sum === N(b?.balance_vnd), `${sum} vs ${b?.balance_vnd}`);

  const invariantSql = `
    select count(*)::int from (
      select coalesce(b.customer_id, l.customer_id) as customer_id
      from public.v_customer_balance b
      full join (select customer_id, sum(debit_vnd - credit_vnd) as net
                 from public.v_customer_ledger group by customer_id) l on l.customer_id = b.customer_id
      where coalesce(l.net, 0) <> coalesce(b.balance_vnd, 0)
    ) x`;
  check("bất biến mọi khách (admin_vn): Σ sổ = balance_vnd", (await val(USERS.vn, invariantSql)) === 0);
  check("bất biến mọi khách (super_admin): Σ sổ = balance_vnd", (await val(USERS.super, invariantSql)) === 0);
  check("có ít nhất 3 khách có phát sinh trong sổ (dữ liệu Giai đoạn 1 + R)",
    N(await val(USERS.vn, "select count(distinct customer_id) from public.v_customer_ledger")) >= 3);

  console.log("Giai đoạn 2 · cột mới của v_customer_balance:");
  check("last_payment_at = 12/11 (bỏ hoàn tiền 20/11 và thanh toán huỷ 25/11)",
    await isAt(USERS.vn, "last_payment_at", "2026-11-12T00:00:00Z"));
  check("last_delivery_at = updated_at của dòng giao muộn nhất",
    await val(USERS.vn, `select b.last_delivery_at = oi.updated_at from public.v_customer_balance b, public.order_items oi
                         where b.customer_id = $1 and oi.id = $2`, [custR, L5]));
  check("FIFO: đã trả 330.000 phủ lần giao 5/11 (300.000) → nợ cũ nhất từ 10/11",
    await isAt(USERS.vn, "oldest_unpaid_delivery_at", "2026-11-10T00:00:00Z"));
  await pay(200000, "payment", "2026-11-26T00:00:00Z", [], "Trả thêm");
  check("FIFO: trả thêm 200.000 (luỹ kế 530.000 > 500.000) → nợ cũ nhất từ 15/11",
    await isAt(USERS.vn, "oldest_unpaid_delivery_at", "2026-11-15T00:00:00Z"));
  await pay(120000, "payment", "2026-11-27T00:00:00Z", []);
  const bPaid = await balanceOf();
  check("trả đủ (nợ 0): oldest_unpaid_delivery_at NULL, last_payment_at = 27/11",
    N(bPaid?.balance_vnd) === 0 && bPaid?.oldest_unpaid_delivery_at === null
      && (await isAt(USERS.vn, "last_payment_at", "2026-11-27T00:00:00Z")), json(bPaid));
  check("bất biến sau khi trả đủ", (await val(USERS.vn, invariantSql)) === 0);
  check("cột cũ của v_customer_balance giữ nguyên thứ tự",
    (await sys(`select string_agg(column_name, ',' order by ordinal_position) as c
                from information_schema.columns where table_schema = 'public' and table_name = 'v_customer_balance'`))[0].c
      === "customer_id,code,name,ordered_vnd,delivered_vnd,paid_vnd,balance_vnd,order_count,"
        + "last_payment_at,last_delivery_at,oldest_unpaid_delivery_at");

  console.log("Giai đoạn 2 · quyền xem sổ công nợ:");
  check("người thiếu payment.read (có order.read) thấy dòng đơn nhưng 0 dòng sổ công nợ",
    (await n(USERS.viewer, "select 1 from public.order_items where id = $1", [L1])) === 1
      && N(await val(USERS.viewer, "select count(*) from public.v_customer_ledger")) === 0);
  check("anon không đọc được sổ công nợ",
    await rejects(() => as(null, "select * from public.v_customer_ledger"))
      || N(await val(null, "select count(*) from public.v_customer_ledger")) === 0);
  // admin_jp đang có payment.read tạm thời (hợp đồng Giai đoạn 1 §0.1). Theo PLAN §7.3 (không có
  // payment.read): thu hồi tạm trong phép thử, admin_jp phải thấy 0 dòng sổ.
  check("admin_jp (payment.read tạm thời §0.1) thấy sổ như admin_vn",
    N(await val(USERS.jp, "select count(*) from public.v_customer_ledger where customer_id = $1", [custR])) === 9
      && N(await val(USERS.vn, "select count(*) from public.v_customer_ledger where customer_id = $1", [custR])) === 9);
  await sys(`delete from public.role_permissions where permission_code = 'payment.read'
             and role_id = (select id from public.roles where code = 'admin_jp')`);
  check("admin_jp theo PLAN §7.3 (không payment.read): 0 dòng sổ công nợ",
    N(await val(USERS.jp, "select count(*) from public.v_customer_ledger")) === 0);
  const jpBal = await row(USERS.jp, "select paid_vnd, last_payment_at from public.v_customer_balance where customer_id = $1", [custR]);
  check("admin_jp không payment.read: v_customer_balance không lộ thanh toán (paid 0, last_payment_at NULL)",
    N(jpBal?.paid_vnd) === 0 && jpBal?.last_payment_at === null, json(jpBal));
  await sys(`insert into public.role_permissions (role_id, permission_code)
             select id, 'payment.read' from public.roles where code = 'admin_jp'`);
}

/**
 * Quyền xem giá bán finance.view_price (migration 20261210000200_price_visibility.sql):
 * cột giá không SELECT thẳng được; view trả NULL giá / doanh thu / công nợ khi thiếu quyền.
 */
async function priceVisibilityChecks(db, as, rejects) {
  const json = (v) => JSON.stringify(v);
  const sys = async (sql, params = []) => (await db.query(sql, params)).rows;
  const row = async (user, sql, params = []) => (await as(user, sql, params)).rows[0];
  const val = async (user, sql, params = []) => Object.values((await row(user, sql, params)) ?? {})[0];
  const N = (x) => (x === null || x === undefined ? null : Number(x));
  const hasPerm = (u, p) => val(u, "select public.has_permission($1)", [p]);

  console.log("Quyền xem giá bán (finance.view_price) · phân bổ:");
  check("admin_vn có finance.view_profit + report.profit + finance.view_price",
    (await hasPerm(USERS.vn, "finance.view_profit")) && (await hasPerm(USERS.vn, "report.profit"))
      && (await hasPerm(USERS.vn, "finance.view_price")));
  check("admin_jp có finance.view_price", await hasPerm(USERS.jp, "finance.view_price"));
  check("super_admin có finance.view_price (gán tường minh + is_super_admin)",
    (await hasPerm(USERS.super, "finance.view_price"))
      && (await sys(`select 1 from public.role_permissions rp join public.roles r on r.id = rp.role_id
                     where r.code = 'super_admin' and rp.permission_code = 'finance.view_price'`)).length === 1);

  // Dữ liệu có sẵn từ các phần trước: dòng ACCEPTED đủ dữ liệu, thuộc đợt, có lịch sử đổi giá.
  const item = (await sys(`
    select oi.id, oi.sales_order_id, so.customer_id, oi.batch_id, oi.unit_price_vnd, oi.qty
    from public.order_items oi join public.sales_orders so on so.id = oi.sales_order_id
    where oi.price_status = 'ACCEPTED' and oi.status not in ('CANCELLED', 'RETURNED')
      and oi.batch_id is not null
      and exists (select 1 from public.order_item_history h where h.order_item_id = oi.id and h.field = 'unit_price_vnd')
    order by oi.created_at limit 1`))[0];
  const delivered = (await sys(`
    select oi.id, so.customer_id from public.order_items oi join public.sales_orders so on so.id = oi.sales_order_id
    where oi.price_status = 'ACCEPTED' and oi.status in ('DELIVERED', 'COMPLETED') and oi.unit_price_vnd > 0
    order by oi.created_at limit 1`))[0];
  const variant = (await sys(
    "select id, last_price_vnd from public.product_variants where last_price_vnd is not null limit 1"))[0];
  check("có dữ liệu mẫu cho phép thử giá bán", !!item && !!delivered && !!variant, json({ item, delivered, variant }));
  if (!item || !delivered || !variant) return;

  check("không ai SELECT thẳng được order_items.unit_price_vnd (kể cả Super Admin)",
    (await rejects(() => as(USERS.super, "select unit_price_vnd from public.order_items limit 1")))
      && (await rejects(() => as(USERS.vn, "select * from public.order_items limit 1"))));
  check("không ai SELECT thẳng được product_variants.last_price_vnd (kể cả Super Admin)",
    await rejects(() => as(USERS.super, "select last_price_vnd from public.product_variants limit 1")));
  check("các cột khác của order_items vẫn đọc được",
    (await as(USERS.jp, "select id, status, price_status, qty, quoted_at from public.order_items where id = $1", [item.id])).rows.length === 1);
  check("view giá chỉ đọc: không ghi / xoá qua v_order_item_prices",
    (await rejects(() => as(USERS.super, "delete from public.v_order_item_prices where order_item_id = $1", [item.id])))
      && (await rejects(() => as(USERS.super, "update public.v_variant_prices set product_id = product_id"))));
  check("anon không đọc được v_order_item_prices",
    await rejects(() => as(null, "select * from public.v_order_item_prices")));

  const snapshot = async (u) => ({
    price: await row(u, "select has_price, unit_price_vnd from public.v_order_item_prices where order_item_id = $1", [item.id]),
    fin: await row(u, `select unit_price_vnd, line_amount_vnd, revenue_vnd, gross_profit_vnd, margin, is_complete
                       from public.v_order_item_financials where id = $1`, [item.id]),
    det: await row(u, "select unit_price_vnd, revenue_vnd from public.v_order_item_details where id = $1", [item.id]),
    batch: await row(u, `select revenue_vnd, expected_revenue_vnd, gross_profit_vnd, margin, line_count
                         from public.v_batch_summary where batch_id = $1`, [item.batch_id]),
    so: await row(u, `select quoted_total_vnd, deposit_required_vnd, deposit_shortfall_vnd, line_count
                      from public.v_sales_order_summary where id = $1`, [item.sales_order_id]),
    bal: await row(u, `select ordered_vnd, delivered_vnd, balance_vnd, order_count
                       from public.v_customer_balance where customer_id = $1`, [delivered.customer_id]),
    ledger: await row(u, "select debit_vnd from public.v_customer_ledger where kind = 'delivery' and ref_id = $1", [delivered.id]),
    variant: await row(u, "select last_price_vnd from public.v_variant_prices where variant_id = $1", [variant.id]),
    history: N(await val(u, "select count(*) from public.order_item_history where order_item_id = $1 and field = 'unit_price_vnd'", [item.id])),
    noPrice: N(await val(u, "select count(*) from public.v_data_quality where 'no_price' = any (issues)")),
  });

  const seesAll = (s) =>
    N(s.price?.unit_price_vnd) === N(item.unit_price_vnd)
      && N(s.fin?.unit_price_vnd) === N(item.unit_price_vnd)
      && N(s.fin?.revenue_vnd) === N(item.qty) * N(item.unit_price_vnd)
      && s.fin?.line_amount_vnd !== null
      && N(s.det?.unit_price_vnd) === N(item.unit_price_vnd)
      && s.batch?.revenue_vnd !== null && s.batch?.expected_revenue_vnd !== null
      && s.so?.quoted_total_vnd !== null && s.so?.deposit_required_vnd !== null
      && s.bal?.ordered_vnd !== null && s.bal?.delivered_vnd !== null && s.bal?.balance_vnd !== null
      && N(s.ledger?.debit_vnd) > 0
      && N(s.variant?.last_price_vnd) === N(variant.last_price_vnd)
      && s.history > 0;

  console.log("Quyền xem giá bán · admin_jp có / không có finance.view_price:");
  const vnBefore = await snapshot(USERS.vn);
  const jpWith = await snapshot(USERS.jp);
  check("admin_vn thấy giá bán, doanh thu, công nợ, giá gần nhất, lịch sử giá", seesAll(vnBefore), json(vnBefore));
  check("admin_jp (có view_price) thấy như admin_vn", seesAll(jpWith), json(jpWith));
  check("admin_jp (có view_price + view_profit) thấy lợi nhuận dòng", jpWith.fin?.gross_profit_vnd !== null && jpWith.fin?.is_complete === true);

  await sys(`delete from public.role_permissions where permission_code = 'finance.view_price'
             and role_id = (select id from public.roles where code = 'admin_jp')`);
  try {
    check("gỡ quyền: admin_jp không còn finance.view_price", !(await hasPerm(USERS.jp, "finance.view_price")));
    check("gỡ quyền: SELECT order_items.unit_price_vnd bị từ chối",
      await rejects(() => as(USERS.jp, "select unit_price_vnd from public.order_items where id = $1", [item.id])));
    check("gỡ quyền: không dò được giá qua WHERE (update … where unit_price_vnd > 0)",
      await rejects(() => as(USERS.jp, "update public.order_items set note = note where unit_price_vnd > 0 returning id")));
    check("gỡ quyền: SELECT product_variants.last_price_vnd bị từ chối",
      await rejects(() => as(USERS.jp, "select last_price_vnd from public.product_variants where id = $1", [variant.id])));

    const jp = await snapshot(USERS.jp);
    check("gỡ quyền: v_order_item_prices vẫn có dòng, has_price đúng, giá NULL",
      jp.price?.has_price === true && jp.price?.unit_price_vnd === null, json(jp.price));
    check("gỡ quyền: v_order_item_financials NULL giá / thành tiền / doanh thu / LN / biên, is_complete giữ nguyên",
      jp.fin && jp.fin.unit_price_vnd === null && jp.fin.line_amount_vnd === null && jp.fin.revenue_vnd === null
        && jp.fin.gross_profit_vnd === null && jp.fin.margin === null && jp.fin.is_complete === jpWith.fin?.is_complete,
      json(jp.fin));
    check("gỡ quyền: v_order_item_details NULL giá / doanh thu", jp.det && jp.det.unit_price_vnd === null && jp.det.revenue_vnd === null);
    check("gỡ quyền: v_batch_summary NULL doanh thu / dự kiến / LN / biên, số dòng giữ nguyên",
      jp.batch && jp.batch.revenue_vnd === null && jp.batch.expected_revenue_vnd === null
        && jp.batch.gross_profit_vnd === null && jp.batch.margin === null
        && N(jp.batch.line_count) === N(jpWith.batch?.line_count), json(jp.batch));
    check("gỡ quyền: v_sales_order_summary NULL tổng đã báo giá / cọc yêu cầu / cọc thiếu",
      jp.so && jp.so.quoted_total_vnd === null && jp.so.deposit_required_vnd === null && jp.so.deposit_shortfall_vnd === null
        && N(jp.so.line_count) === N(jpWith.so?.line_count), json(jp.so));
    check("gỡ quyền: v_customer_balance NULL đã đặt / đã giao / công nợ",
      jp.bal && jp.bal.ordered_vnd === null && jp.bal.delivered_vnd === null && jp.bal.balance_vnd === null
        && jp.bal.order_count === jpWith.bal?.order_count, json(jp.bal));
    check("gỡ quyền: v_customer_ledger (payment.read) dòng giao có debit NULL", jp.ledger && jp.ledger.debit_vnd === null, json(jp.ledger));
    check("gỡ quyền: v_variant_prices.last_price_vnd NULL", jp.variant && jp.variant.last_price_vnd === null);
    check("gỡ quyền: lịch sử đổi giá bán bị ẩn (0 dòng field = unit_price_vnd)", jp.history === 0);
    check("gỡ quyền: v_data_quality không báo nhầm 'no_price'", jp.noPrice === jpWith.noPrice, `${jp.noPrice} vs ${jpWith.noPrice}`);
    check("gỡ quyền admin_jp không ảnh hưởng admin_vn", seesAll(await snapshot(USERS.vn)));
  } finally {
    await sys(`insert into public.role_permissions (role_id, permission_code)
               select id, 'finance.view_price' from public.roles where code = 'admin_jp' on conflict do nothing`);
  }
  check("trả lại quyền: admin_jp thấy lại giá bán / doanh thu", seesAll(await snapshot(USERS.jp)));

  console.log("Quyền xem giá bán · ghi giá không đổi:");
  const qid = "00000000-0000-4000-8000-0000000000a4";
  await sys("insert into auth.users (id, email) values ($1, 'quoter@test.local')", [qid]);
  await sys("insert into public.roles (code, name) values ('test_quoter', 'Báo giá không xem giá (test)')");
  await sys(`insert into public.role_permissions (role_id, permission_code)
             select r.id, p from public.roles r, unnest(array['order.read', 'quote.write', 'quote.accept']) p
             where r.code = 'test_quoter'`);
  await sys("insert into public.user_roles (user_id, role_id) select $1, id from public.roles where code = 'test_quoter'", [qid]);
  // Dòng đã mua, chưa báo giá (tạo bằng ghi tin cậy, không có auth.uid()).
  const target = (await sys(`
    with so as (
      insert into public.sales_orders (customer_id) select customer_id from public.sales_orders limit 1 returning id
    )
    insert into public.order_items (sales_order_id, line_no, requested_text, variant_id, status)
    select so.id, 1, 'thử báo giá không xem giá', $1, 'PURCHASED' from so
    returning id, variant_id`, [variant.id]))[0];
  if (target) {
    check("quote.write thiếu view_price: vẫn báo giá được",
      N(await val(qid, "select public.quote_order_items($1::jsonb)", [json([{ order_item_id: target.id, unit_price_vnd: 333000 }])])) === 1);
    check("… nhưng đọc lại giá vừa đặt thì NULL",
      (await val(qid, "select unit_price_vnd from public.v_order_item_prices where order_item_id = $1", [target.id])) === null
        && N(await val(USERS.vn, "select unit_price_vnd from public.v_order_item_prices where order_item_id = $1", [target.id])) === 333000);
    check("respond_quote (trigger) cập nhật last_price_vnd dù người ghi nhận thiếu view_price / product.write",
      N(await val(qid, "select public.respond_quote($1::uuid[], true, null)", [`{${target.id}}`])) === 1
        && N((await sys("select last_price_vnd from public.product_variants where id = $1", [target.variant_id]))[0]?.last_price_vnd) === 333000);
  } else {
    check("có dòng đã mua chưa đồng ý giá để thử báo giá", false);
  }

  console.log("Quyền xem giá bán · view chạy quyền chủ sở hữu tự lọc dòng:");
  const nid = "00000000-0000-4000-8000-0000000000a5";
  await sys("insert into auth.users (id, email) values ($1, 'noread@test.local')", [nid]);
  await sys("insert into public.roles (code, name) values ('test_noread', 'Chỉ xem giá, không đọc đơn / sản phẩm (test)')");
  await sys(`insert into public.role_permissions (role_id, permission_code)
             select id, 'finance.view_price' from public.roles where code = 'test_noread'`);
  await sys("insert into public.user_roles (user_id, role_id) select $1, id from public.roles where code = 'test_noread'", [nid]);
  check("thiếu order.read: v_order_item_prices trả 0 dòng (dù có view_price)",
    N(await val(nid, "select count(*) from public.v_order_item_prices")) === 0
      && N((await sys("select count(*) as c from public.order_items"))[0].c) > 0);
  check("thiếu product.read: v_variant_prices trả 0 dòng (dù có view_price)",
    N(await val(nid, "select count(*) from public.v_variant_prices")) === 0);
  check("hai view giá có security_barrier",
    N((await sys(`select count(*) as c from pg_class where relname in ('v_order_item_prices', 'v_variant_prices')
                  and reloptions @> array['security_barrier=true']`))[0].c) === 2);

  console.log("Quyền xem giá bán · công nợ cần cả payment.read:");
  // admin_jp đang có payment.read tạm thời (§0.1): gỡ tạm để thử cấu hình "xem giá, không xem thanh toán".
  await sys(`delete from public.role_permissions where permission_code = 'payment.read'
             and role_id = (select id from public.roles where code = 'admin_jp')`);
  try {
    const jpBal = await row(USERS.jp, `select delivered_vnd, balance_vnd, oldest_unpaid_delivery_at
                                       from public.v_customer_balance where customer_id = $1`, [delivered.customer_id]);
    check("có view_price, thiếu payment.read: thấy đã giao nhưng công nợ / nợ cũ nhất NULL (không ra số sai)",
      jpBal?.delivered_vnd != null && jpBal?.balance_vnd === null && jpBal?.oldest_unpaid_delivery_at === null, json(jpBal));
  } finally {
    await sys(`insert into public.role_permissions (role_id, permission_code)
               select id, 'payment.read' from public.roles where code = 'admin_jp' on conflict do nothing`);
  }
  check("admin_vn (đủ quyền) vẫn thấy công nợ",
    (await row(USERS.vn, "select balance_vnd from public.v_customer_balance where customer_id = $1", [delivered.customer_id]))?.balance_vnd != null);
}

/**
 * Giá gợi ý cần cả finance.view_cost và finance.view_price
 * (migration 20261210000300_suggested_price_visibility.sql): cột không SELECT thẳng được;
 * view trả NULL khi thiếu một trong hai quyền; ghi giá gợi ý (phiếu mua / sửa ước tính) không đổi.
 */
async function suggestedPriceVisibilityChecks(db, as, rejects) {
  const json = (v) => JSON.stringify(v);
  const sys = async (sql, params = []) => (await db.query(sql, params)).rows;
  const row = async (user, sql, params = []) => (await as(user, sql, params)).rows[0];
  const val = async (user, sql, params = []) => Object.values((await row(user, sql, params)) ?? {})[0];
  const N = (x) => (x === null || x === undefined ? null : Number(x));
  const hasPerm = (u, p) => val(u, "select public.has_permission($1)", [p]);
  const stored = async (id) =>
    N((await sys("select suggested_unit_price_vnd as s from public.order_item_costs where order_item_id = $1", [id]))[0]?.s);

  console.log("Giá gợi ý (finance.view_cost + finance.view_price):");
  // Dòng mới ở trạng thái Đã chốt (ghi tin cậy, không có auth.uid()), biến thể có cân nặng.
  const line = (await sys(`
    with so as (
      insert into public.sales_orders (customer_id) select customer_id from public.sales_orders limit 1 returning id
    )
    insert into public.order_items (sales_order_id, line_no, requested_text, variant_id, qty, status)
    select so.id, 1, 'thử giá gợi ý', v.id, 1, 'CONFIRMED'
    from so, lateral (select id from public.product_variants where weight_g is not null order by id limit 1) v
    returning id`))[0];
  check("có dòng Đã chốt để thử giá gợi ý", !!line);
  if (!line) return;

  check("không ai SELECT thẳng được order_item_costs.suggested_unit_price_vnd (kể cả Super Admin)",
    (await rejects(() => as(USERS.super, "select suggested_unit_price_vnd from public.order_item_costs limit 1")))
      && (await rejects(() => as(USERS.jp, "select * from public.order_item_costs limit 1"))));
  check("các cột khác của order_item_costs vẫn đọc được (view_cost)",
    (await as(USERS.jp, "select order_item_id, unit_cost_jpy, est_unit_shipping_vnd, markup_pct from public.order_item_costs limit 1")).rows.length === 1);
  check("view giá gợi ý chỉ đọc, anon không đọc được",
    (await rejects(() => as(USERS.super, "delete from public.v_order_item_suggested_prices where order_item_id = $1", [line.id])))
      && (await rejects(() => as(null, "select * from public.v_order_item_suggested_prices"))));
  check("v_order_item_suggested_prices có security_barrier",
    N((await sys(`select count(*) as c from pg_class where relname = 'v_order_item_suggested_prices'
                  and reloptions @> array['security_barrier=true']`))[0].c) === 1);

  const snapshot = async (u) => ({
    sp: await row(u, "select suggested_unit_price_vnd from public.v_order_item_suggested_prices where order_item_id = $1", [line.id]),
    fin: await row(u, "select suggested_unit_price_vnd, unit_cost_jpy, unit_cost_vnd from public.v_order_item_financials where id = $1", [line.id]),
    det: await row(u, "select suggested_unit_price_vnd, unit_cost_vnd, est_unit_shipping_vnd, markup_pct from public.v_order_item_details where id = $1", [line.id]),
    queue: await row(u, "select suggested_unit_price_vnd, unit_cost_vnd from public.v_quote_queue where id = $1", [line.id]),
  });

  await sys(`delete from public.role_permissions where permission_code = 'finance.view_price'
             and role_id = (select id from public.roles where code = 'admin_jp')`);
  let expected = null;
  try {
    check("gỡ quyền: admin_jp không còn finance.view_price, vẫn có view_cost",
      !(await hasPerm(USERS.jp, "finance.view_price")) && (await hasPerm(USERS.jp, "finance.view_cost")));

    const po = await val(USERS.jp, "select public.create_purchase(null, null, 'thử giá gợi ý', $1::jsonb)",
      [json([{ order_item_id: line.id, unit_cost_jpy: 1000 }])]);
    expected = await stored(line.id);
    check("thiếu view_price: create_purchase vẫn ghi giá gợi ý", !!po && expected !== null && expected > 0, String(expected));

    check("thiếu view_price: SELECT suggested_unit_price_vnd bị từ chối",
      await rejects(() => as(USERS.jp, "select suggested_unit_price_vnd from public.order_item_costs where order_item_id = $1", [line.id])));
    check("thiếu view_price: không dò được giá gợi ý qua WHERE / RETURNING",
      (await rejects(() => as(USERS.jp,
        "update public.order_item_costs set markup_pct = markup_pct where suggested_unit_price_vnd > 0 returning order_item_id")))
        && (await rejects(() => as(USERS.jp,
          "update public.order_item_costs set markup_pct = markup_pct where order_item_id = $1 returning suggested_unit_price_vnd", [line.id]))));

    const jp = await snapshot(USERS.jp);
    check("thiếu view_price: v_order_item_suggested_prices có dòng, giá gợi ý NULL",
      !!jp.sp && jp.sp.suggested_unit_price_vnd === null, json(jp.sp));
    check("thiếu view_price: v_order_item_financials / details / quote_queue giá gợi ý NULL, giá vốn vẫn thấy",
      jp.fin?.suggested_unit_price_vnd === null && N(jp.fin?.unit_cost_jpy) === 1000 && jp.fin?.unit_cost_vnd !== null
        && jp.det?.suggested_unit_price_vnd === null && jp.det?.unit_cost_vnd !== null
        && jp.det?.est_unit_shipping_vnd !== null && jp.det?.markup_pct !== null
        && jp.queue?.suggested_unit_price_vnd === null && jp.queue?.unit_cost_vnd !== null,
      json(jp));

    check("thiếu view_price: UPDATE thẳng giá gợi ý vẫn ghi được (chỉ ghi, không đọc)",
      (await as(USERS.jp, "update public.order_item_costs set suggested_unit_price_vnd = $2 where order_item_id = $1 returning order_item_id",
        [line.id, 999000])).rows.length === 1 && (await stored(line.id)) === 999000);
    await sys("update public.order_item_costs set suggested_unit_price_vnd = $2 where order_item_id = $1", [line.id, expected]);

    const vn = await snapshot(USERS.vn);
    check("gỡ quyền admin_jp không ảnh hưởng admin_vn",
      N(vn.fin?.suggested_unit_price_vnd) === expected && N(vn.queue?.suggested_unit_price_vnd) === expected, json(vn));
  } finally {
    await sys(`insert into public.role_permissions (role_id, permission_code)
               select id, 'finance.view_price' from public.roles where code = 'admin_jp' on conflict do nothing`);
  }
  const jpBack = await snapshot(USERS.jp);
  check("trả lại quyền: admin_jp thấy giá gợi ý ở mọi view",
    expected !== null && N(jpBack.sp?.suggested_unit_price_vnd) === expected
      && N(jpBack.fin?.suggested_unit_price_vnd) === expected && N(jpBack.det?.suggested_unit_price_vnd) === expected
      && N(jpBack.queue?.suggested_unit_price_vnd) === expected, json(jpBack));

  const viewer = await snapshot(USERS.viewer);
  check("có view_price nhưng thiếu view_cost: không thấy giá gợi ý (view giá gợi ý 0 dòng, view tài chính NULL)",
    (await hasPerm(USERS.viewer, "finance.view_price")) && !(await hasPerm(USERS.viewer, "finance.view_cost"))
      && viewer.sp === undefined && N(await val(USERS.viewer, "select count(*) from public.v_order_item_suggested_prices")) === 0
      && viewer.fin?.suggested_unit_price_vnd === null && viewer.fin?.unit_cost_vnd === null
      && viewer.det?.suggested_unit_price_vnd === null,
    json(viewer));
  check("thiếu view_cost: SELECT thẳng order_item_costs không thấy dòng nào / bị từ chối cột giá gợi ý",
    N(await val(USERS.viewer, "select count(*) from public.order_item_costs")) === 0
      && (await rejects(() => as(USERS.viewer, "select suggested_unit_price_vnd from public.order_item_costs"))));

  // Huỷ phiếu mua (security invoker) vẫn xoá được giá gợi ý dù người huỷ thiếu view_price.
  await sys(`delete from public.role_permissions where permission_code = 'finance.view_price'
             and role_id = (select id from public.roles where code = 'admin_jp')`);
  try {
    const po = (await sys("select purchase_id from public.purchase_items where order_item_id = $1", [line.id]))[0]?.purchase_id;
    await as(USERS.jp, "select public.cancel_purchase($1, 'thử giá gợi ý')", [po]);
    check("thiếu view_price: cancel_purchase vẫn xoá snapshot giá gợi ý", (await stored(line.id)) === null);
  } finally {
    await sys(`insert into public.role_permissions (role_id, permission_code)
               select id, 'finance.view_price' from public.roles where code = 'admin_jp' on conflict do nothing`);
  }
}

/** v_variant_vendor_history: lần mua gần nhất + số lần theo (biến thể, người bán); giá ¥ theo finance.view_cost. */
async function shoppingHistoryChecks(db, as) {
  const sys = async (sql, params = []) => (await db.query(sql, params)).rows;
  const rows = async (user, sql, params = []) => (await as(user, sql, params)).rows;
  const N = (x) => (x === null || x === undefined ? null : Number(x));

  console.log("Danh sách đi mua · v_variant_vendor_history:");
  const variant = (await sys("select id from public.product_variants order by created_at limit 1"))[0]?.id;
  const vendor = (await sys("select id from public.vendors where is_active order by created_at limit 1"))[0]?.id;
  if (!variant || !vendor) {
    check("có biến thể và người bán để thử lịch sử mua", false);
    return;
  }
  // 3 phiếu cùng người bán (2 cùng ngày, phiếu tạo sau thắng) + 1 phiếu huỷ mới hơn (bỏ qua). Ghi tin cậy.
  const mk = async (date, created, status, cost) => {
    const po = (await sys(`insert into public.purchases (po_number, vendor_id, purchase_date, status, created_at)
                           values ('PO-TEST-' || gen_random_uuid(), $1, $2, $3, $4) returning id`,
      [vendor, date, status, created]))[0].id;
    await sys("insert into public.purchase_items (purchase_id, variant_id, qty, unit_cost_jpy) values ($1, $2, 1, $3)",
      [po, variant, cost]);
  };
  await sys("delete from public.purchase_items where variant_id = $1", [variant]);
  await mk("2026-01-01", "2026-01-01T01:00:00Z", "OPEN", 1500);
  await mk("2026-02-01", "2026-02-01T01:00:00Z", "OPEN", 1700);
  await mk("2026-02-01", "2026-02-01T09:00:00Z", "OPEN", 1650);
  await mk("2026-03-01", "2026-03-01T01:00:00Z", "CANCELLED", 999);

  const q = `select last_purchase_date::text as d, last_unit_cost_jpy as c, times_bought as n
             from public.v_variant_vendor_history where variant_id = $1 and vendor_id = $2`;
  const jp = (await rows(USERS.jp, q, [variant, vendor]))[0];
  check("lần gần nhất: ngày mới nhất, hoà ngày thì phiếu tạo sau; bỏ phiếu huỷ; đếm 3 lần",
    jp?.d === "2026-02-01" && N(jp?.c) === 1650 && N(jp?.n) === 3, JSON.stringify(jp));

  // Người có purchase.write nhưng thiếu finance.view_cost: thấy lịch sử, không thấy giá.
  await sys(`delete from public.role_permissions where permission_code = 'finance.view_cost'
             and role_id = (select id from public.roles where code = 'admin_jp')`);
  try {
    const noCost = (await rows(USERS.jp, q, [variant, vendor]))[0];
    check("thiếu finance.view_cost: vẫn thấy nơi mua / số lần, giá ¥ NULL",
      noCost?.d === "2026-02-01" && noCost?.c === null && N(noCost?.n) === 3, JSON.stringify(noCost));
  } finally {
    await sys(`insert into public.role_permissions (role_id, permission_code)
               select id, 'finance.view_cost' from public.roles where code = 'admin_jp' on conflict do nothing`);
  }
  // test_noread (chỉ finance.view_price, tạo ở priceVisibilityChecks): không purchase.write / view_cost.
  const noRead = "00000000-0000-4000-8000-0000000000a5";
  check("người không có purchase.write / finance.view_cost: 0 dòng (theo RLS phiếu mua)",
    (await rows(noRead, "select count(*)::int as c from public.v_variant_vendor_history"))[0]?.c === 0);
}

/**
 * Giá mua ¥ của dòng phiếu mua chỉ đọc được khi có finance.view_cost
 * (migration 20261211000100_purchase_cost_privacy.sql): cột purchase_items.unit_cost_jpy không SELECT
 * thẳng được; v_purchase_item_costs / v_variant_vendor_history (chủ sở hữu) trả NULL khi thiếu view_cost.
 */
async function purchaseCostPrivacyChecks(db, as, rejects) {
  const json = (v) => JSON.stringify(v);
  const sys = async (sql, params = []) => (await db.query(sql, params)).rows;
  const rows = async (user, sql, params = []) => (await as(user, sql, params)).rows;
  const val = async (user, sql, params = []) => Object.values((await rows(user, sql, params))[0] ?? {})[0];
  const N = (x) => (x === null || x === undefined ? null : Number(x));
  const hasPerm = (u, p) => val(u, "select public.has_permission($1)", [p]);
  const errOf = async (fn) => {
    try {
      await fn();
      return null;
    } catch (err) {
      return err.message ?? String(err);
    }
  };
  const noRead = "00000000-0000-4000-8000-0000000000a5"; // test_noread (priceVisibilityChecks): chỉ finance.view_price

  console.log("Giá mua ¥ dòng phiếu mua (finance.view_cost):");
  const vendor = (await sys("select id from public.vendors where is_active order by created_at limit 1"))[0]?.id;
  // Hai dòng Đã chốt mới (ghi tin cậy, không có auth.uid()), cùng biến thể.
  const lines = await sys(`
    with so as (
      insert into public.sales_orders (customer_id) select customer_id from public.sales_orders limit 1 returning id
    )
    insert into public.order_items (sales_order_id, line_no, requested_text, variant_id, qty, status)
    select so.id, n, 'thử giá mua ¥', v.id, 1, 'CONFIRMED'
    from so, generate_series(1, 2) n,
         lateral (select id from public.product_variants order by created_at desc, id limit 1) v
    returning id, variant_id`);
  check("có người bán và 2 dòng Đã chốt để thử giá mua ¥", !!vendor && lines.length === 2);
  if (!vendor || lines.length !== 2) return;
  const [lineA, lineB] = lines;

  check("không ai SELECT thẳng được purchase_items.unit_cost_jpy (kể cả Super Admin / admin_jp)",
    (await rejects(() => as(USERS.super, "select unit_cost_jpy from public.purchase_items limit 1")))
      && (await rejects(() => as(USERS.jp, "select * from public.purchase_items limit 1")))
      && (await rejects(() => as(USERS.jp, "select id from public.purchase_items where unit_cost_jpy > 0"))));
  check("hai view giá mua có security_barrier",
    N((await sys(`select count(*) as c from pg_class where relname in ('v_purchase_item_costs', 'v_variant_vendor_history')
                  and reloptions @> array['security_barrier=true']`))[0].c) === 2);
  check("view giá mua chỉ đọc, anon không đọc được",
    (await rejects(() => as(USERS.super, "delete from public.v_purchase_item_costs")))
      && (await rejects(() => as(null, "select * from public.v_purchase_item_costs")))
      && (await rejects(() => as(null, "select * from public.v_variant_vendor_history"))));

  // admin_jp (purchase.write + view_cost) tạo phiếu mua ngày xa để chắc chắn là "lần gần nhất".
  const po = await val(USERS.jp, "select public.create_purchase($1, '2099-01-01', 'thử giá mua ¥', $2::jsonb)",
    [vendor, json([{ order_item_id: lineA.id, unit_cost_jpy: 1234 }])]);
  check("có view_cost: create_purchase tạo phiếu", !!po);
  if (!po) return;
  const piId = (await sys("select id from public.purchase_items where purchase_id = $1", [po]))[0]?.id;

  const costQ = "select purchase_item_id, purchase_id, unit_cost_jpy from public.v_purchase_item_costs where purchase_id = $1";
  const histQ = `select last_purchase_date::text as d, last_unit_cost_jpy as c, times_bought as n
                 from public.v_variant_vendor_history where variant_id = $1 and vendor_id = $2`;
  const jpCost = await rows(USERS.jp, costQ, [po]);
  const superCost = await rows(USERS.super, costQ, [po]);
  const vnCost = await rows(USERS.vn, costQ, [po]);
  check("có view_cost (admin_jp / Super Admin / admin_vn): v_purchase_item_costs thấy đúng giá ¥",
    [jpCost, superCost, vnCost].every((r) => r.length === 1 && r[0].purchase_item_id === piId && N(r[0].unit_cost_jpy) === 1234),
    json({ jpCost, superCost, vnCost }));
  const jpHist = (await rows(USERS.jp, histQ, [lineA.variant_id, vendor]))[0];
  check("có view_cost: v_variant_vendor_history thấy giá ¥ lần gần nhất",
    jpHist?.d === "2099-01-01" && N(jpHist?.c) === 1234 && N(jpHist?.n) >= 1, json(jpHist));
  check("admin_vn (view_cost, không purchase.write) vẫn thấy lịch sử mua có giá",
    !(await hasPerm(USERS.vn, "purchase.write"))
      && N((await rows(USERS.vn, histQ, [lineA.variant_id, vendor]))[0]?.c) === 1234);

  await sys(`delete from public.role_permissions where permission_code = 'finance.view_cost'
             and role_id = (select id from public.roles where code = 'admin_jp')`);
  try {
    check("gỡ quyền: admin_jp có purchase.write, không còn finance.view_cost",
      (await hasPerm(USERS.jp, "purchase.write")) && !(await hasPerm(USERS.jp, "finance.view_cost")));
    check("thiếu view_cost: SELECT unit_cost_jpy bị từ chối, không dò được qua WHERE",
      (await rejects(() => as(USERS.jp, "select unit_cost_jpy from public.purchase_items where purchase_id = $1", [po])))
        && (await rejects(() => as(USERS.jp, "select id from public.purchase_items where unit_cost_jpy = 1234"))));
    const plain = await rows(USERS.jp, "select id, purchase_id, order_item_id, variant_id, qty from public.purchase_items where purchase_id = $1", [po]);
    check("thiếu view_cost: các cột khác của purchase_items vẫn đọc được (RLS purchase.write)",
      plain.length === 1 && plain[0].id === piId, json(plain));
    const noCost = await rows(USERS.jp, costQ, [po]);
    check("thiếu view_cost: v_purchase_item_costs có dòng, giá ¥ NULL",
      noCost.length === 1 && noCost[0].purchase_item_id === piId && noCost[0].unit_cost_jpy === null, json(noCost));
    const noCostHist = (await rows(USERS.jp, histQ, [lineA.variant_id, vendor]))[0];
    check("thiếu view_cost: v_variant_vendor_history có dòng (ngày / số lần như trên), giá ¥ NULL",
      noCostHist?.d === jpHist?.d && noCostHist?.c === null && N(noCostHist?.n) === N(jpHist?.n), json(noCostHist));

    // Hiện trạng (không do migration này): create_purchase upsert order_item_costs, RLS insert cần view_cost.
    const before = N((await sys("select count(*) as c from public.purchase_items"))[0].c);
    const err = await errOf(() => as(USERS.jp, "select public.create_purchase($1, null, 'thử thiếu view_cost', $2::jsonb)",
      [vendor, json([{ order_item_id: lineB.id, unit_cost_jpy: 500 }])]));
    check("hiện trạng: thiếu view_cost thì create_purchase bị từ chối ở order_item_costs (RLS), không do purchase_items",
      !!err && err.includes("order_item_costs") && !err.includes("purchase_items")
        && N((await sys("select count(*) as c from public.purchase_items"))[0].c) === before,
      String(err));

    const cancelErr = await errOf(() => as(USERS.jp, "select public.cancel_purchase($1, 'thử thiếu view_cost')", [po]));
    const after = (await sys(`select p.status as ps, oi.status as os from public.purchases p, public.order_items oi
                              where p.id = $1 and oi.id = $2`, [po, lineA.id]))[0];
    check("thiếu view_cost: cancel_purchase vẫn chạy (phiếu CANCELLED, dòng về Đã chốt)",
      cancelErr === null && after?.ps === "CANCELLED" && after?.os === "CONFIRMED", `${cancelErr} ${json(after)}`);
  } finally {
    await sys(`insert into public.role_permissions (role_id, permission_code)
               select id, 'finance.view_cost' from public.roles where code = 'admin_jp' on conflict do nothing`);
  }
  check("trả lại quyền: admin_jp thấy lại giá ¥ qua v_purchase_item_costs",
    N((await rows(USERS.jp, costQ, [po]))[0]?.unit_cost_jpy) === 1234);
  check("phiếu đã huỷ không còn tính vào lịch sử mua",
    (await rows(USERS.jp, histQ, [lineA.variant_id, vendor]))[0]?.d !== "2099-01-01");

  check("không có purchase.write / finance.view_cost: cả hai view trả 0 dòng",
    !(await hasPerm(noRead, "purchase.write")) && !(await hasPerm(noRead, "finance.view_cost"))
      && N(await val(noRead, "select count(*) from public.v_purchase_item_costs")) === 0
      && N(await val(noRead, "select count(*) from public.v_variant_vendor_history")) === 0
      && N((await sys("select count(*) as c from public.purchase_items"))[0].c) > 0);
}

/**
 * Hàng tồn → chuyển sang khách khác (20261211000200_stock_transfer.sql, PLAN §3.2.2 / §3.8 P1).
 * Dữ liệu chứng từ nhập qua RPC; chỉ master data dựng bằng ngữ cảnh tin cậy.
 */
async function stockTransferChecks(db, as, rejects) {
  const arr = (ids) => `{${ids.join(",")}}`;
  const json = (v) => JSON.stringify(v);
  const sys = async (sql, params = []) => (await db.query(sql, params)).rows;
  const rows = async (user, sql, params = []) => (await as(user, sql, params)).rows;
  const val = async (user, sql, params = []) => Object.values((await rows(user, sql, params))[0] ?? {})[0];
  const N = (x) => (x === null || x === undefined ? null : Number(x));
  const errOf = async (fn) => {
    try {
      await fn();
      return null;
    } catch (err) {
      return err.message ?? String(err);
    }
  };
  const transfer = (u, item, qty, target = null, newCust = null, note = null) =>
    val(u, "select public.transfer_stock_item($1, $2, $3, $4, $5)", [item, qty, target, newCust, note]);
  const createSO = (u, cust, items) =>
    val(u, "select public.create_sales_order($1, null, null, 'zalo', null, null, $2::jsonb)", [cust, json(items)]);
  const linesOf = async (so) =>
    sys(`select id, line_no, qty, status, price_status, batch_id, transferred_from_item_id, note
         from public.order_items where sales_order_id = $1 order by line_no`, [so]);
  const item = async (id) =>
    (await sys(`select oi.id, oi.sales_order_id, oi.line_no, oi.qty, oi.status, oi.price_status, oi.batch_id,
                       oi.variant_id, oi.requested_text, oi.unit_price_vnd, oi.needs_review,
                       oi.transferred_from_item_id, oi.note, so.so_number, so.customer_id, so.status as so_status
                from public.order_items oi join public.sales_orders so on so.id = oi.sales_order_id
                where oi.id = $1`, [id]))[0];
  const costOf = async (id) => (await sys("select * from public.order_item_costs where order_item_id = $1", [id]))[0];

  console.log("Chuyển hàng tồn · chuẩn bị:");
  await sys("insert into public.brands (name) values ('Hãng tồn thử') on conflict do nothing");
  const prodId = (await sys(
    `insert into public.products (name_vi, brand_id, category_id)
     select 'Sản phẩm tồn thử 100g', b.id, c.id from public.brands b, public.categories c
     where b.name = 'Hãng tồn thử' and c.code = 'cosmetics' returning id`))[0].id;
  const variant = (await sys(
    "insert into public.product_variants (product_id, weight_g) values ($1, 100) returning id", [prodId]))[0].id;
  const custS = (await sys("insert into public.customers (name) values ('Khách tồn nguồn') returning id"))[0].id;
  const custT = (await sys(
    "insert into public.customers (name, markup_pct) values ('Khách tồn nhận 30%', 30) returning id"))[0].id;
  const custU = (await sys(
    "insert into public.customers (name, markup_pct) values ('Khách tồn đơn mới 10%', 10) returning id"))[0].id;
  const custOff = (await sys(
    "insert into public.customers (name, is_active) values ('Khách tồn ngưng', false) returning id"))[0].id;
  const vendor = (await sys("select id from public.vendors where is_active order by created_at limit 1"))[0].id;
  const carrier = (await sys("select id from public.carriers limit 1"))[0].id;
  const defMarkup = N((await sys("select public.setting_numeric('default_markup_pct') as m"))[0].m) ?? 20;

  // Đơn nguồn: L1 (SL 3, sẽ chuyển một phần), L2 (SL 1, chuyển toàn bộ), L3 (Đã báo giá), L4 (Đã chốt)
  const soS = await createSO(USERS.vn, custS, [
    { requested_text: "3 sp tồn", variant_id: variant, qty: 3 },
    { requested_text: "1 sp tồn (L2)", variant_id: variant, qty: 1 },
    { requested_text: "1 sp tồn (L3)", variant_id: variant, qty: 1 },
    { requested_text: "1 sp tồn (L4)", variant_id: variant, qty: 1 },
  ]);
  const [L1, L2, L3, L4] = (await linesOf(soS)).map((r) => r.id);
  // Đơn chỉ có một dòng tồn (chuyển hết → đơn nguồn không còn dòng hoạt động)
  const soX = await createSO(USERS.vn, custS, [{ requested_text: "1 sp tồn (X)", variant_id: variant, qty: 1 }]);
  const [X1] = (await linesOf(soX)).map((r) => r.id);

  const po = await val(USERS.jp, "select public.create_purchase($1, null, 'thử hàng tồn', $2::jsonb)", [vendor, json([
    { order_item_id: L1, unit_cost_jpy: 1000 },
    { order_item_id: L2, unit_cost_jpy: 1000 },
    { order_item_id: L3, unit_cost_jpy: 1000 },
    { order_item_id: X1, unit_cost_jpy: 1000 },
  ])]);
  await val(USERS.vn, "select public.quote_order_items($1::jsonb)", [json([
    { order_item_id: L1, unit_price_vnd: 300000 },
    { order_item_id: L2, unit_price_vnd: 300000 },
    { order_item_id: L3, unit_price_vnd: 300000 },
    { order_item_id: X1, unit_price_vnd: 300000 },
  ])]);
  await val(USERS.vn, "select public.respond_quote($1::uuid[], false, 'khách không lấy nữa')", [arr([L1, L2, X1])]);

  const bt = await val(USERS.jp, "select public.create_batch('Đợt hàng tồn', $1, null)", [carrier]);
  await val(USERS.jp, "select public.assign_items_to_batch($1::uuid[], $2)", [arr([L1]), bt]);
  await as(USERS.jp, "update public.batches set shipping_actual_vnd = 90000 where id = $1", [bt]);
  await as(USERS.jp, "select public.recalculate_batch($1)", [bt]);

  const soT = await createSO(USERS.vn, custT, [{ requested_text: "1 món khác", variant_id: variant, qty: 1 }]);
  const soSame = await createSO(USERS.vn, custS, [{ requested_text: "đơn cùng khách", variant_id: variant, qty: 1 }]);
  const soDone = await createSO(USERS.vn, custT, [{ requested_text: "đơn sẽ huỷ", variant_id: variant, qty: 1 }]);
  const [D1] = (await linesOf(soDone)).map((r) => r.id);
  await val(USERS.vn, "select public.set_order_items_status($1::uuid[], 'CANCELLED', 'thử')", [arr([D1])]);
  const l1Before = await item(L1);
  check("chuẩn bị: L1 là hàng tồn trong đợt (REJECTED, PURCHASED), đơn huỷ đã CANCELLED",
    l1Before?.price_status === "REJECTED" && l1Before?.status === "PURCHASED" && l1Before?.batch_id === bt
      && N(l1Before?.qty) === 3 && N((await costOf(L1))?.unit_shipping_vnd) === 30000
      && (await sys("select status from public.sales_orders where id = $1", [soDone]))[0]?.status === "CANCELLED");

  console.log("Chuyển hàng tồn · từ chối:");
  check("anon không gọi được transfer_stock_item",
    await rejects(() => as(null, "select public.transfer_stock_item($1, 1, $2)", [L2, soT])));
  check("admin_jp (thiếu order.update) bị từ chối",
    await rejects(() => transfer(USERS.jp, L2, 1, soT)));
  check("dòng Đã báo giá (QUOTED) không phải hàng tồn", await rejects(() => transfer(USERS.vn, L3, 1, soT)));
  check("dòng Đã chốt (CONFIRMED) không phải hàng tồn", await rejects(() => transfer(USERS.vn, L4, 1, soT)));
  await val(USERS.vn, "select public.set_order_items_status($1::uuid[], 'CANCELLED', 'thử huỷ')", [arr([L4])]);
  check("dòng đã huỷ (CANCELLED) không phải hàng tồn", await rejects(() => transfer(USERS.vn, L4, 1, soT)));
  const overErr = await errOf(() => transfer(USERS.vn, L1, 4, soT));
  check("SL chuyển > SL tồn bị chặn", !!overErr && overErr.includes("vượt"), String(overErr));
  check("SL chuyển = 0 / âm / 3 chữ số thập phân bị chặn",
    (await rejects(() => transfer(USERS.vn, L1, 0, soT)))
      && (await rejects(() => transfer(USERS.vn, L1, -1, soT)))
      && (await rejects(() => transfer(USERS.vn, L1, 1.234, soT))));
  check("đơn nhận cùng khách bị chặn", await rejects(() => transfer(USERS.vn, L1, 1, soSame)));
  check("đơn nhận chính là đơn nguồn bị chặn", await rejects(() => transfer(USERS.vn, L1, 1, soS)));
  check("đơn mới cho chính khách nguồn bị chặn", await rejects(() => transfer(USERS.vn, L1, 1, null, custS)));
  check("đơn mới cho khách ngưng hoạt động bị chặn", await rejects(() => transfer(USERS.vn, L1, 1, null, custOff)));
  check("đơn nhận không đang mở (CANCELLED) bị chặn", await rejects(() => transfer(USERS.vn, L1, 1, soDone)));
  const custOld = (await sys("insert into public.customers (name) values ('Khách tồn sắp ngưng') returning id"))[0].id;
  const soOld = await createSO(USERS.vn, custOld, [{ requested_text: "đơn khách sắp ngưng", variant_id: variant, qty: 1 }]);
  await sys("update public.customers set is_active = false where id = $1", [custOld]);
  const offErr = await errOf(() => transfer(USERS.vn, L1, 1, soOld));
  check("đơn nhận đang mở nhưng khách đã ngưng hoạt động bị chặn",
    !!offErr && offErr.includes("ngưng hoạt động"), String(offErr));
  check("truyền cả đơn nhận lẫn khách mới bị chặn", await rejects(() => transfer(USERS.vn, L1, 1, soT, custU)));
  check("không truyền nơi nhận bị chặn", await rejects(() => transfer(USERS.vn, L1, 1)));
  check("các lần bị chặn không đổi gì ở dòng nguồn",
    N((await item(L1))?.qty) === 3 && (await item(L1))?.status === "PURCHASED"
      && N((await sys("select count(*) as c from public.order_items where sales_order_id = $1", [soS]))[0].c) === 4);

  console.log("Chuyển hàng tồn · một phần sang đơn mới:");
  await sys(`delete from public.role_permissions where permission_code = 'order.create'
             and role_id = (select id from public.roles where code = 'admin_vn')`);
  try {
    check("thiếu order.create: không tạo được đơn mới khi chuyển",
      await rejects(() => transfer(USERS.vn, L1, 2, null, custU)));
  } finally {
    await sys(`insert into public.role_permissions (role_id, permission_code)
               select id, 'order.create' from public.roles where code = 'admin_vn' on conflict do nothing`);
  }
  const n1Id = await transfer(USERS.vn, L1, 2, null, custU, "khách U lấy giúp");
  const n1 = await item(n1Id);
  const src1 = await item(L1);
  const soS1 = await linesOf(soS);
  const t1 = soS1.find((r) => r.status === "TRANSFERRED");
  check("trả về id dòng mới", typeof n1Id === "string" && !!n1);
  check("dòng nguồn giảm SL 3 → 1, vẫn là hàng tồn (REJECTED, PURCHASED, cùng đợt)",
    N(src1?.qty) === 1 && src1?.price_status === "REJECTED" && src1?.status === "PURCHASED" && src1?.batch_id === bt);
  check("đơn nguồn có thêm dòng T (dòng 5): TRANSFERRED, SL 2, REJECTED, cùng đợt",
    soS1.length === 5 && t1?.line_no === 5 && N(t1?.qty) === 2 && t1?.price_status === "REJECTED"
      && t1?.batch_id === bt, json(soS1));
  const newSo = (await sys(
    "select so_number, customer_id, status, note, channel, deposit_pct from public.sales_orders where id = $1",
    [n1?.sales_order_id]))[0];
  check("đơn mới cho khách U: OPEN, số SO-, ghi chú 'Chuyển hàng tồn từ <SO nguồn>'",
    newSo?.customer_id === custU && newSo?.status === "OPEN" && /^SO-\d{4}-\d{4}$/.test(newSo?.so_number ?? "")
      && newSo?.note === `Chuyển hàng tồn từ ${src1?.so_number}` && newSo?.channel === "zalo", json(newSo));
  check("dòng mới N: dòng 1, SL 2, cùng trạng thái hàng / đợt / biến thể / lời khách, NOT_PRICED, chưa có giá",
    n1?.line_no === 1 && N(n1?.qty) === 2 && n1?.status === "PURCHASED" && n1?.batch_id === bt
      && n1?.variant_id === variant && n1?.requested_text === "3 sp tồn" && n1?.price_status === "NOT_PRICED"
      && n1?.unit_price_vnd === null && n1?.needs_review === false && n1?.note === "khách U lấy giúp", json(n1));
  check("N.transferred_from_item_id = dòng T", n1?.transferred_from_item_id === t1?.id);
  const cSrc = await costOf(L1);
  const cT = await costOf(t1?.id);
  const cN1 = await costOf(n1Id);
  const expN1 = N((await sys("select public.suggested_unit_price($1, $2, $3, $4, 10, public.setting_numeric('price_rounding_vnd')) as p",
    [cSrc.unit_cost_jpy, cSrc.fx_rate_jpy_vnd, cSrc.est_unit_shipping_vnd, cSrc.est_unit_packing_vnd]))[0].p);
  const sameCost = (a, b) => ["unit_cost_jpy", "fx_rate_jpy_vnd", "vendor_id", "est_unit_shipping_vnd", "est_unit_packing_vnd",
    "unit_shipping_vnd", "unit_packing_vnd", "unit_other_vnd", "shipping_override"]
    .every((k) => String(a?.[k]) === String(b?.[k])) && String(a?.purchase_date) === String(b?.purchase_date);
  check("giữ nguyên giá vốn: N sao giá vốn ¥ / tỷ giá / ngày mua / người bán / ước tính / chi phí thực tế",
    sameCost(cN1, cSrc) && N(cN1?.unit_cost_jpy) === 1000, json({ cN1, cSrc }));
  check(`% lãi tính lại theo khách đích (10%, nguồn ${defMarkup}%) và giá gợi ý = suggested_unit_price`,
    N(cSrc?.markup_pct) === defMarkup && N(cN1?.markup_pct) === 10 && N(cN1?.suggested_unit_price_vnd) === expN1
      && expN1 !== N(cSrc?.suggested_unit_price_vnd), json({ cN1, expN1 }));
  check("T sao nguyên bản ghi chi phí của dòng nguồn", sameCost(cT, cSrc) && N(cT?.markup_pct) === N(cSrc?.markup_pct));
  const hist = await rows(USERS.vn,
    `select order_item_id, field, old_value, new_value, note, changed_by from public.order_item_history
     where order_item_id = any($1::uuid[]) and field in ('transferred_to', 'transferred_from', 'qty') order by id`,
    [arr([L1, t1?.id, n1Id])]);
  const hOf = (id, f) => hist.find((h) => h.order_item_id === id && h.field === f);
  check("lịch sử: SL dòng nguồn 3 → 1 do trigger ghi",
    hOf(L1, "qty")?.old_value === "3.00" && hOf(L1, "qty")?.new_value === "1.00", json(hist));
  check("lịch sử: 'transferred_to' trên dòng nguồn và T, ghi 'Chuyển 2 sang SO-… dòng 1' + ghi chú, người ghi",
    hOf(L1, "transferred_to")?.new_value === n1Id && hOf(t1?.id, "transferred_to")?.new_value === n1Id
      && hOf(t1?.id, "transferred_to")?.note === `Chuyển 2 sang ${newSo?.so_number} dòng 1 · khách U lấy giúp`
      && hOf(t1?.id, "transferred_to")?.changed_by === USERS.vn, json(hist));
  check("lịch sử: 'transferred_from' trên N, ghi 'Chuyển 2 từ SO-… dòng 5'",
    hOf(n1Id, "transferred_from")?.new_value === t1?.id
      && hOf(n1Id, "transferred_from")?.note === `Chuyển 2 từ ${src1?.so_number} dòng 5 · khách U lấy giúp`, json(hist));
  check("N vào 'Chờ báo giá' (v_quote_queue); T không vào",
    (await rows(USERS.vn, "select id from public.v_quote_queue where id = any($1::uuid[])", [arr([n1Id, t1?.id])]))
      .map((r) => r.id).join() === n1Id);
  check("hàng tồn (định nghĩa hợp đồng) trên v_order_item_details: còn L1 SL 1, không có T",
    json((await rows(USERS.vn, `select id, qty from public.v_order_item_details
      where sales_order_id = $1 and price_status = 'REJECTED'
        and status in ('PURCHASED','PACKED','SHIPPED','ARRIVED_VN') order by line_no`, [soS]))
      .map((r) => [r.id, N(r.qty)])) === json([[L1, 1], [L2, 1]]));

  console.log("Chuyển hàng tồn · đợt không đếm hai lần:");
  await as(USERS.jp, "select public.recalculate_batch($1)", [bt]);
  const alloc = await sys(`select oi.id, oi.status, oi.qty, c.unit_shipping_vnd from public.order_items oi
    join public.order_item_costs c on c.order_item_id = oi.id where oi.batch_id = $1`, [bt]);
  const live = alloc.filter((r) => r.status !== "TRANSFERRED");
  const liveSum = live.reduce((s, r) => s + N(r.qty) * N(r.unit_shipping_vnd), 0);
  check("recalculate_batch: dòng nguồn (SL 1) + N (SL 2) nhận đủ 90.000, T không tham gia",
    live.length === 2 && liveSum === 90000 && live.every((r) => N(r.unit_shipping_vnd) === 30000), json(alloc));
  check("chi phí của T không bị phân bổ lại (giữ bản sao lúc chuyển)",
    N((await costOf(t1?.id))?.unit_shipping_vnd) === 30000
      && alloc.filter((r) => r.status === "TRANSFERRED").length === 1);
  await as(USERS.jp, "update public.batches set shipping_actual_vnd = 60000 where id = $1", [bt]);
  await as(USERS.jp, "select public.recalculate_batch($1)", [bt]);
  check("đổi cước đợt 60.000 → dòng nguồn + N = 20.000 / đv; T giữ 30.000",
    N((await costOf(L1))?.unit_shipping_vnd) === 20000 && N((await costOf(n1Id))?.unit_shipping_vnd) === 20000
      && N((await costOf(t1?.id))?.unit_shipping_vnd) === 30000);
  const bsum = (await rows(USERS.jp, "select line_count, needs_review_count from public.v_batch_summary where batch_id = $1", [bt]))[0];
  check("v_batch_summary: chỉ đếm N (nguồn REJECTED và T bị loại)", N(bsum?.line_count) === 1, json(bsum));

  console.log("Chuyển hàng tồn · toàn bộ sang đơn có sẵn:");
  const n2Id = await transfer(USERS.vn, L2, 1, soT);
  const l2 = await item(L2);
  const n2 = await item(n2Id);
  const soTso = (await sys("select so_number from public.sales_orders where id = $1", [soT]))[0].so_number;
  check("chuyển toàn bộ: dòng nguồn → TRANSFERRED, SL giữ 1, không sinh dòng T mới",
    l2?.status === "TRANSFERRED" && N(l2?.qty) === 1 && l2?.price_status === "REJECTED"
      && (await linesOf(soS)).length === 5);
  check("N2 ở đơn có sẵn: dòng 2, SL 1, transferred_from = dòng nguồn, PURCHASED, NOT_PRICED",
    n2?.sales_order_id === soT && n2?.line_no === 2 && N(n2?.qty) === 1 && n2?.transferred_from_item_id === L2
      && n2?.status === "PURCHASED" && n2?.price_status === "NOT_PRICED" && n2?.note === null, json(n2));
  const cL2 = await costOf(L2);
  const cN2 = await costOf(n2Id);
  const expN2 = N((await sys("select public.suggested_unit_price($1, $2, $3, $4, 30, public.setting_numeric('price_rounding_vnd')) as p",
    [cL2.unit_cost_jpy, cL2.fx_rate_jpy_vnd, cL2.est_unit_shipping_vnd, cL2.est_unit_packing_vnd]))[0].p);
  check("N2: giữ giá vốn, % lãi khách T = 30%, giá gợi ý tính lại",
    sameCost(cN2, cL2) && N(cN2?.markup_pct) === 30 && N(cN2?.suggested_unit_price_vnd) === expN2, json({ cN2, expN2 }));
  const l2Hist = await rows(USERS.vn,
    "select field, old_value, new_value, note from public.order_item_history where order_item_id = $1 order by id", [L2]);
  check("lịch sử dòng nguồn: status → TRANSFERRED kèm ghi chú 'Chuyển 1 sang <SO> dòng 2' + 'transferred_to'",
    l2Hist.some((h) => h.field === "status" && h.new_value === "TRANSFERRED" && h.note === `Chuyển 1 sang ${soTso} dòng 2`)
      && l2Hist.some((h) => h.field === "transferred_to" && h.new_value === n2Id), json(l2Hist));
  check("đơn nguồn vẫn OPEN (còn dòng hàng tồn L1, dòng báo giá L3)",
    (await sys("select status from public.sales_orders where id = $1", [soS]))[0].status === "OPEN");
  check("chuyển lại dòng đã TRANSFERRED bị chặn", await rejects(() => transfer(USERS.vn, L2, 1, soT)));

  const nxId = await transfer(USERS.vn, X1, 1, soT, null, "chuyển hết");
  check("đơn nguồn chỉ còn dòng TRANSFERRED → đơn CANCELLED (như dòng huỷ); đơn nhận vẫn OPEN",
    (await sys("select status from public.sales_orders where id = $1", [soX]))[0].status === "CANCELLED"
      && (await sys("select status from public.sales_orders where id = $1", [soT]))[0].status === "OPEN" && !!nxId);

  console.log("Chuyển hàng tồn · tiền / công nợ không tính dòng TRANSFERRED:");
  const sum = (await rows(USERS.vn, "select quoted_total_vnd from public.v_sales_order_summary where id = $1", [soS]))[0];
  check("v_sales_order_summary đơn nguồn: chỉ tính L3 (300.000), không tính T / dòng từ chối",
    N(sum?.quoted_total_vnd) === 300000, json(sum));
  const bal = (await rows(USERS.vn, "select ordered_vnd, delivered_vnd from public.v_customer_balance where customer_id = $1", [custS]))[0];
  check("v_customer_balance khách nguồn: 0 (không dòng nào ACCEPTED)",
    N(bal?.ordered_vnd) === 0 && N(bal?.delivered_vnd) === 0, json(bal));
  check("v_data_quality không có T", (await rows(USERS.vn,
    "select 1 from public.v_data_quality where id = any($1::uuid[])", [arr([t1?.id, L2])])).length === 0);

  console.log("Chuyển hàng tồn · khoá trạng thái / liên kết:");
  check("không UPDATE thẳng sang TRANSFERRED (kể cả Super Admin)",
    await rejects(() => as(USERS.super, "update public.order_items set status = 'TRANSFERRED' where id = $1", [L1])));
  check("set_order_items_status không nhận TRANSFERRED",
    await rejects(() => as(USERS.super, "select public.set_order_items_status($1::uuid[], 'TRANSFERRED', 'x')", [arr([L1])])));
  check("dòng TRANSFERRED không đổi trạng thái / ghi chú / đợt được",
    (await rejects(() => as(USERS.super, "update public.order_items set status = 'CANCELLED' where id = $1", [L2])))
      && (await rejects(() => as(USERS.super, "update public.order_items set note = 'x' where id = $1", [t1?.id])))
      && (await rejects(() => as(USERS.jp, "select public.assign_items_to_batch($1::uuid[], null)", [arr([t1?.id])]))));
  check("không ghi thẳng transferred_from_item_id (UPDATE / INSERT)",
    (await rejects(() => as(USERS.super, "update public.order_items set transferred_from_item_id = $1 where id = $2", [L2, L3])))
      && (await rejects(() => as(USERS.super, "update public.order_items set transferred_from_item_id = null where id = $1", [n2Id])))
      && (await rejects(() => as(USERS.super,
        `insert into public.order_items (sales_order_id, line_no, requested_text, variant_id, transferred_from_item_id, status)
         values ($1, 99, 'x', $2, $3, 'CONFIRMED')`, [soT, variant, t1?.id]))));
  check("authenticated đọc được cột transferred_from_item_id",
    (await val(USERS.vn, "select transferred_from_item_id from public.order_items where id = $1", [n2Id])) === L2);
  check("chi phí dòng TRANSFERRED bị khoá (set_item_actual_costs)",
    await rejects(() => as(USERS.jp, "select public.set_item_actual_costs($1, 1000, null)", [t1?.id])));
  const oosErr = await errOf(() =>
    as(USERS.jp, "select public.set_order_items_status($1::uuid[], 'OUT_OF_STOCK', 'x')", [arr([n2Id])]));
  check("hàng tồn nhận về không chuyển Hết hàng (PURCHASED → OUT_OF_STOCK) — chặn đường vòng về Đã chốt",
    !!oosErr && oosErr.includes("hàng tồn chuyển từ đơn khác")
      && (await item(n2Id))?.status === "PURCHASED", String(oosErr));
  check("hàng tồn nhận về không quay lại Đã chốt (PURCHASED → CONFIRMED)",
    await rejects(() => as(USERS.jp, "select public.set_order_items_status($1::uuid[], 'CONFIRMED', 'x')", [arr([n2Id])])));
  const cancelErr = await errOf(() => as(USERS.jp, "select public.cancel_purchase($1, 'thử')", [po]));
  check("cancel_purchase bị chặn khi hàng của phiếu đã chuyển sang khách khác",
    !!cancelErr && cancelErr.includes("hàng tồn đã chuyển")
      && (await sys("select status from public.purchases where id = $1", [po]))[0].status === "OPEN", String(cancelErr));
  const src = async (fn) => (await sys(
    "select prosrc from pg_proc where proname = $1 and pronamespace = 'public'::regnamespace", [fn]))[0]?.prosrc ?? "";
  const cpSrc = await src("cancel_purchase");
  const lockAt = cpSrc.search(/order by oi\.id\s+for update;/);
  check("cancel_purchase khoá các dòng đơn của phiếu (FOR UPDATE, theo id) TRƯỚC khi kiểm tra hàng tồn đã chuyển",
    lockAt > 0 && lockAt < cpSrc.indexOf("transferred_to") && lockAt < cpSrc.indexOf("'PACKED', 'SHIPPED'"));
  const tsSrc = await src("transfer_stock_item");
  const advAt = tsSrc.indexOf("pg_advisory_xact_lock");
  const nkuAt = tsSrc.indexOf("for no key update");
  const srcLockAt = tsSrc.search(/where oi\.id = p_item_id for update;/);
  check("transfer_stock_item khoá theo thứ tự: advisory lock đơn → đơn FOR NO KEY UPDATE → dòng nguồn FOR UPDATE",
    advAt > 0 && advAt < nkuAt && nkuAt < srcLockAt && !/so\.id = p_target_order_id\s+for update/.test(tsSrc)
      && srcLockAt < tsSrc.indexOf("không phải hàng tồn"));
  check("N báo giá được như dòng thường (quote_order_items)",
    N(await val(USERS.vn, "select public.quote_order_items($1::jsonb)",
      [json([{ order_item_id: n2Id, unit_price_vnd: 350000 }])])) === 1);
  check("N đóng gói / về Đã mua được (không cần phiếu mua riêng)",
    N(await val(USERS.jp, "select public.set_order_items_status($1::uuid[], 'PACKED')", [arr([n1Id])])) === 1
      && N(await val(USERS.jp, "select public.set_order_items_status($1::uuid[], 'PURCHASED')", [arr([n1Id])])) === 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

/**
 * Ngôn ngữ giao diện theo tài khoản (migration 20261211000300_profile_locale):
 * mặc định 'vi'; người dùng chỉ đổi locale của chính mình qua set_my_locale(text).
 */
async function profileLocaleChecks(db, as, rejects) {
  const sys = async (sql, params = []) => (await db.query(sql, params)).rows;
  const localeOf = async (id) => (await sys("select locale from public.profiles where id = $1", [id]))[0]?.locale;

  console.log("Ngôn ngữ giao diện:");
  const nonVi = (await sys("select count(*)::int as n from public.profiles where locale <> 'vi'"))[0].n;
  const total = (await sys("select count(*)::int as n from public.profiles"))[0].n;
  check("mọi hồ sơ hiện có / seed mặc định locale = 'vi'", total > 0 && nonVi === 0, `${nonVi}/${total} khác vi`);

  const own = (await as(USERS.vn, "select full_name, region, is_active, locale from public.profiles where id = $1", [USERS.vn])).rows[0];
  check("người dùng đọc được full_name, region, is_active, locale của mình", own?.locale === "vi" && own?.region !== undefined);

  const before = (await sys("select full_name, phone, region, is_active from public.profiles where id = $1", [USERS.vn]))[0];
  await as(USERS.vn, "select public.set_my_locale('en')");
  check("set_my_locale('en') đổi locale của chính mình", (await localeOf(USERS.vn)) === "en");
  const readBack = (await as(USERS.vn, "select locale from public.profiles where id = $1", [USERS.vn])).rows[0]?.locale;
  check("đọc lại locale = 'en' dưới vai trò người dùng", readBack === "en");
  const after = (await sys("select full_name, phone, region, is_active from public.profiles where id = $1", [USERS.vn]))[0];
  check("set_my_locale không đổi cột khác của hồ sơ", JSON.stringify(before) === JSON.stringify(after));
  check("locale người khác không bị ảnh hưởng", (await localeOf(USERS.jp)) === "vi" && (await localeOf(USERS.super)) === "vi");

  check("từ chối locale không hợp lệ ('ja')", await rejects(() => as(USERS.vn, "select public.set_my_locale('ja')")));
  check("từ chối locale null", await rejects(() => as(USERS.vn, "select public.set_my_locale(null)")));
  check("từ chối locale rỗng", await rejects(() => as(USERS.vn, "select public.set_my_locale('')")));
  check("ràng buộc CHECK chặn locale lạ khi ghi thẳng",
    await rejects(() => as(USERS.vn, "update public.profiles set locale = 'fr' where id = $1", [USERS.vn])));
  check("locale vẫn 'en' sau các lần gọi lỗi", (await localeOf(USERS.vn)) === "en");

  const otherUpd = await as(USERS.vn, "update public.profiles set locale = 'en' where id = $1 returning id", [USERS.jp]);
  check("không UPDATE thẳng được locale của người khác (RLS)", otherUpd.rows.length === 0 && (await localeOf(USERS.jp)) === "vi");
  check("không tự đổi region của mình (giữ nguyên guard cũ)",
    await rejects(() => as(USERS.vn, "update public.profiles set region = 'JP' where id = $1", [USERS.vn])));
  check("không tự khoá / mở tài khoản của mình (giữ nguyên guard cũ)",
    await rejects(() => as(USERS.vn, "update public.profiles set is_active = false where id = $1", [USERS.vn])));

  check("anon không gọi được set_my_locale",
    await rejects(() => as(null, "select public.set_my_locale('en')")));
  const priv = (await sys(
    `select has_function_privilege('anon', 'public.set_my_locale(text)', 'execute') as anon,
            has_function_privilege('authenticated', 'public.set_my_locale(text)', 'execute') as auth`))[0];
  check("quyền EXECUTE: anon không, authenticated có", priv.anon === false && priv.auth === true);
  const fn = (await sys(
    `select p.prosecdef, p.proconfig from pg_proc p
     where p.oid = 'public.set_my_locale(text)'::regprocedure`))[0];
  check("set_my_locale là SECURITY DEFINER với search_path rỗng",
    fn?.prosecdef === true && (fn?.proconfig ?? []).some((c) => /^search_path=("")?$/.test(c)));

  await as(USERS.vn, "select public.set_my_locale('vi')");
  check("đổi lại về 'vi'", (await localeOf(USERS.vn)) === "vi");
}

/** % lãi theo nhóm khách (settings.markup) và hạn sử dụng (20261212000100). */
async function markupExpiryChecks(db, as, rejects) {
  const sys = async (sql, params = []) => (await db.query(sql, params)).rows;
  const val = async (u, sql, params = []) => Object.values((await as(u, sql, params)).rows[0] ?? {})[0];
  const setMarkup = async (u, key, value) =>
    (await as(u, "update public.app_settings set value = $2::jsonb where key = $1 returning key", [key, value])).rows.length;

  console.log("% lãi theo nhóm khách:");
  check("Admin VN sửa được % lãi mặc định", (await setMarkup(USERS.vn, "default_markup_pct", "20")) === 1);
  check("Admin JP sửa được % lãi nhóm khách", (await setMarkup(USERS.jp, "markup_pct_family", "5")) === 1);
  check("Admin VN không sửa được cài đặt khác (tỷ giá, làm tròn, tài khoản)",
    (await setMarkup(USERS.vn, "fx_rate_jpy_vnd", "999")) === 0
      && (await setMarkup(USERS.vn, "price_rounding_vnd", "1")) === 0
      && (await setMarkup(USERS.vn, "bank_account_no", '"1"')) === 0);
  check("từ chối % lãi âm / chữ", (await rejects(() => setMarkup(USERS.vn, "markup_pct_family", "-1")))
    && (await rejects(() => setMarkup(USERS.vn, "markup_pct_family", '"abc"'))));
  const role = (await sys("select id from public.roles where code = 'admin_vn'"))[0].id;
  await sys("delete from public.role_permissions where role_id = $1 and permission_code = 'settings.markup'", [role]);
  check("Super Admin gỡ quyền thì Admin VN hết sửa được", (await setMarkup(USERS.vn, "default_markup_pct", "30")) === 0);
  await sys("insert into public.role_permissions (role_id, permission_code) values ($1, 'settings.markup')", [role]);

  const variant = (await sys("select id from public.product_variants where is_active order by variant_sku limit 1"))[0].id;
  await sys("update public.products set markup_pct = null where id = (select product_id from public.product_variants where id = $1)", [variant]);
  const buy = async (group, own = null) => {
    const cust = (await sys(
      "insert into public.customers (code, name, group_code, markup_pct) values ('MK-' || gen_random_uuid(), 'Khách markup', $1, $2) returning id",
      [group, own]))[0].id;
    const so = await val(USERS.vn, "select public.create_sales_order($1, null, null, 'zalo', null, null, $2::jsonb)",
      [cust, JSON.stringify([{ requested_text: "x", variant_id: variant, qty: 2 }])]);
    const it = (await sys("select id, status from public.order_items where sales_order_id = $1", [so]))[0];
    if (it.status === "WISHLIST") await as(USERS.vn, "select public.set_order_items_status($1::uuid[], 'CONFIRMED')", [`{${it.id}}`]);
    await as(USERS.jp, "select public.create_purchase(null, null, null, $1::jsonb)", [JSON.stringify([{ order_item_id: it.id, unit_cost_jpy: 1000 }])]);
    return { item: it.id, markup: Number((await sys("select markup_pct from public.order_item_costs where order_item_id = $1", [it.id]))[0].markup_pct) };
  };
  const fam = await buy("family");
  check("nhóm đã đặt % thì dùng % của nhóm", fam.markup === 5, String(fam.markup));
  check("nhóm để trống thì dùng % mặc định", (await buy("retail")).markup === 20);
  check("% riêng của khách thắng % nhóm", (await buy("family", 12)).markup === 12);
  await setMarkup(USERS.jp, "markup_pct_family", '""');
  check("xoá % nhóm thì về mặc định, dòng cũ giữ nguyên", (await buy("family")).markup === 20
    && Number((await sys("select markup_pct from public.order_item_costs where order_item_id = $1", [fam.item]))[0].markup_pct) === 5);

  console.log("Hạn sử dụng:");
  const put = (u, id, days) => as(u,
    `insert into public.order_item_expiries (order_item_id, expiry_date)
     values ($1, (now() at time zone 'Asia/Ho_Chi_Minh')::date + $2::int)
     on conflict (order_item_id) do update set expiry_date = excluded.expiry_date`, [id, days]);
  const warn = async (id) => (await as(USERS.vn, "select days_left, is_warning from public.v_item_expiry where order_item_id = $1", [id])).rows[0];
  await put(USERS.jp, fam.item, 8);
  check("còn 8 ngày: chưa cảnh báo", (await warn(fam.item))?.is_warning === false);
  await put(USERS.vn, fam.item, 7);
  check("còn 7 ngày: cảnh báo", (await warn(fam.item))?.is_warning === true);
  await put(USERS.vn, fam.item, -1);
  const late = await warn(fam.item);
  check("quá hạn: vẫn cảnh báo, số ngày âm", late?.is_warning === true && Number(late?.days_left) === -1);
  check("anon không đọc / ghi được hạn sử dụng",
    await rejects(() => as(null, "select * from public.v_item_expiry")) && await rejects(() => put(null, fam.item, 1)));

  await as(USERS.vn, "select public.quote_order_items($1::jsonb)", [JSON.stringify([{ order_item_id: fam.item, unit_price_vnd: 300000 }])]);
  await as(USERS.vn, "select public.respond_quote($1::uuid[], false, 'đắt')", [`{${fam.item}}`]);
  const other = (await sys("insert into public.customers (code, name) values ('MK-OTHER', 'Khách nhận') returning id"))[0].id;
  const moved = await val(USERS.vn, "select public.transfer_stock_item($1, 1, null, $2, null)", [fam.item, other]);
  check("chuyển một phần hàng tồn: hạn sử dụng đi theo sang khách mới", Number((await warn(moved))?.days_left) === -1);
  const rest = await val(USERS.vn, "select public.transfer_stock_item($1, 1, null, $2, null)", [fam.item, other]);
  check("chuyển hết hàng tồn: hạn sử dụng đi theo, dòng cũ hết cảnh báo",
    (await warn(rest))?.is_warning === true && (await warn(fam.item))?.is_warning === false);
  await as(USERS.jp, "delete from public.order_item_expiries where order_item_id = $1", [rest]);
  check("xoá được hạn sử dụng", (await warn(rest)) === undefined);

  const back = await buy("retail");
  await put(USERS.jp, back.item, 3);
  await put(USERS.vn, back.item, 2);
  check("updated_by là người sửa cuối", (await sys("select updated_by from public.order_item_expiries where order_item_id = $1", [back.item]))[0].updated_by === USERS.vn);
  await as(USERS.vn, "update public.order_item_expiries set updated_by = $2 where order_item_id = $1", [back.item, USERS.super]);
  check("không giả mạo được updated_by", (await sys("select updated_by from public.order_item_expiries where order_item_id = $1", [back.item]))[0].updated_by === USERS.vn);
  const po = (await sys("select purchase_id from public.purchase_items where order_item_id = $1", [back.item]))[0].purchase_id;
  await as(USERS.jp, "select public.cancel_purchase($1, 'mua nhầm')", [po]);
  check("huỷ đơn mua thì bỏ hạn sử dụng của món đó", (await warn(back.item)) === undefined);
}

async function auditChecks(db, as) {
  console.log("Nhật ký thao tác:");
  const n = async (table) =>
    (await db.query("select count(*)::int as n from public.audit_logs where table_name = $1", [table])).rows[0].n;
  const role = (await db.query("select id from public.roles where code = 'admin_vn'")).rows[0].id;

  const perms = await n("role_permissions");
  await as(USERS.super, "delete from public.role_permissions where role_id = $1 and permission_code = 'settings.markup'", [role]);
  await as(USERS.super, "insert into public.role_permissions (role_id, permission_code) values ($1, 'settings.markup')", [role]);
  const last = (await db.query("select * from public.audit_logs where table_name = 'role_permissions' order by id desc limit 1")).rows[0];
  check("gỡ rồi cấp quyền: ghi 2 dòng nhật ký, đúng người làm",
    (await n("role_permissions")) === perms + 2 && last?.changed_by === USERS.super && last?.new_data.permission_code === "settings.markup");

  const profiles = await n("profiles");
  await as(USERS.vn, "update public.profiles set locale = 'en' where id = $1", [USERS.vn]);
  await as(USERS.vn, "update public.profiles set locale = 'vi' where id = $1", [USERS.vn]);
  check("đổi ngôn ngữ không ghi nhật ký", (await n("profiles")) === profiles);
  await as(USERS.super, "update public.profiles set is_active = false where id = $1", [USERS.vn]);
  await as(USERS.super, "update public.profiles set is_active = true where id = $1", [USERS.vn]);
  check("khoá / mở tài khoản có ghi nhật ký", (await n("profiles")) === profiles + 2);

  const seen = async (u) => (await as(u, "select count(*)::int as n from public.audit_logs")).rows[0].n;
  check("chỉ Super Admin đọc được nhật ký",
    (await seen(USERS.super)) > 0 && (await seen(USERS.jp)) === 0 && (await seen(USERS.vn)) === 0);
  const gone = await as(USERS.super, "delete from public.audit_logs returning id").then((r) => r.rows.length, () => 0);
  check("không ai xoá được nhật ký từ app", gone === 0);
}

/** Quy trình Quotation → SO → PO → Shipment → Delivery → Incoming Payment + xoá đơn huỷ + xác minh email. */
async function processChecks(db, as, rejects) {
  const sys = async (sql, p = []) => {
    await db.query("select set_config('request.jwt.claim.sub', '', false)");
    return (await db.query(sql, p)).rows;
  };
  const val = async (u, sql, p = []) => Object.values((await as(u, sql, p)).rows[0] ?? {})[0];
  const J = JSON.stringify;
  const cust = (await sys("insert into public.customers (code, name) values ('QT-CUST', 'Khách báo giá') returning id"))[0].id;
  const variant = (await sys("select id from public.product_variants where is_active order by variant_sku limit 1"))[0].id;
  const save = (u, items, id = null, owner = null) => val(u,
    "select public.save_quotation($1, $2, $3, null, null, 'zalo', 0, null, $4::jsonb)", [id, cust, owner, J(items)]);
  const items = [
    { requested_text: "món A", variant_id: variant, qty: 2, est_unit_cost_jpy: 1000, unit_price_vnd: 300000 },
    { requested_text: "món B", variant_id: variant, qty: 1, unit_price_vnd: 100000 },
    { requested_text: "món lạ", qty: 1 },
  ];

  console.log("Báo giá:");
  check("admin_jp (thiếu quote.write) không tạo được báo giá", await rejects(() => save(USERS.jp, items)));
  const qt = await save(USERS.vn, items, null, USERS.jp);
  const head = (await sys("select * from public.quotations where id = $1", [qt]))[0];
  check("số QT tự sinh, người tạo khác người phụ trách",
    /^QT-\d{4}-\d{4}$/.test(head.qt_number) && head.created_by === USERS.vn && head.owner_id === USERS.jp);
  check("tổng báo giá = SL × giá", Number(await val(USERS.vn, "select total_vnd from public.v_quotation_summary where id = $1", [qt])) === 700000);
  check("không đọc thẳng được cột giá / giá vốn, kể cả Super Admin",
    await rejects(() => as(USERS.super, "select unit_price_vnd from public.quotation_items"))
      && await rejects(() => as(USERS.super, "select est_unit_cost_jpy from public.quotation_items")));
  const view = (await as(USERS.viewer, "select * from public.v_quotation_items where quotation_id = $1 order by line_no", [qt])).rows;
  check("người thiếu finance.view_cost không thấy giá vốn dự kiến", view.length === 3 && view.every((r) => r.est_unit_cost_jpy === null));
  check("không ghi thẳng được bảng báo giá",
    await rejects(() => as(USERS.super, "update public.quotations set status = 'SENT'"))
      && await rejects(() => as(USERS.super, "delete from public.quotation_items")));
  check("anon không đọc / gọi được",
    await rejects(() => as(null, "select * from public.v_quotation_summary"))
      && await rejects(() => as(null, "select public.convert_quotation($1)", [qt])));
  check("còn mục chưa có giá thì chưa gửi được", await rejects(() => as(USERS.vn, "select public.set_quotation_status($1, 'SENT')", [qt])));
  check("mục chưa khớp sản phẩm thì chưa chuyển thành đơn được",
    await rejects(() => as(USERS.vn, "select public.convert_quotation($1)", [qt])));
  const qi = (await sys("select id, line_no from public.quotation_items where quotation_id = $1 order by line_no", [qt]));
  check("admin_jp không chuyển báo giá thành đơn được", await rejects(() => as(USERS.jp, "select public.convert_quotation($1)", [qt])));

  const hint = (await as(USERS.vn, "select * from public.quotation_price_hint($1, $2, 1000)", [cust, variant])).rows[0];
  check("giá đề xuất = công thức PLAN §3.8, bội số 5.000", Number(hint.suggested_unit_price_vnd) >= 216000 && Number(hint.suggested_unit_price_vnd) % 5000 === 0);

  const so = await val(USERS.vn, "select public.convert_quotation($1, $2::uuid[], 'OK qua Zalo')", [qt, `{${qi[0].id}}`]);
  const lines = await sys("select * from public.order_items where sales_order_id = $1", [so]);
  const order = (await sys("select * from public.sales_orders where id = $1", [so]))[0];
  check("khách lấy một phần: đơn chỉ có mục đã chọn, giá đã đồng ý",
    lines.length === 1 && lines[0].status === "CONFIRMED" && lines[0].price_status === "ACCEPTED" && Number(lines[0].unit_price_vnd) === 300000);
  check("đơn giữ người phụ trách của báo giá, người tạo là người bấm", order.owner_id === USERS.jp && order.created_by === USERS.vn);
  check("báo giá đã thành đơn: không sửa / chuyển lần hai được",
    await rejects(() => as(USERS.vn, "select public.convert_quotation($1)", [qt])) && await rejects(() => save(USERS.vn, items, qt)));
  const item = lines[0].id;
  check("không chèn thẳng được mục có sẵn giá", await rejects(() => as(USERS.vn,
    "insert into public.order_items (sales_order_id, line_no, requested_text, variant_id, status, price_status, unit_price_vnd) values ($1, 9, 'x', $2, 'CONFIRMED', 'ACCEPTED', 1)", [so, variant])));
  check("mục đã đồng ý giá không đổi sản phẩm được", await rejects(() => as(USERS.vn,
    "update public.order_items set variant_id = (select id from public.product_variants where id <> $2 limit 1) where id = $1", [item, variant])));
  const st = async (id) => (await sys("select status, price_status from public.order_items where id = $1", [id]))[0];
  check("chưa mua thì chưa báo giá lại được", await rejects(() => as(USERS.vn, "select public.reopen_item_price($1)", [item])));
  await val(USERS.jp, "select public.create_purchase(null, null, null, $1::jsonb)", [J([{ order_item_id: item, unit_cost_jpy: 2500 }])]);
  check("mua xong vẫn giữ giá đã đồng ý", (await st(item)).price_status === "ACCEPTED");
  check("admin_jp không báo giá lại được", await rejects(() => as(USERS.jp, "select public.reopen_item_price($1)", [item])));
  check("không tự mở lại giá bằng câu UPDATE", await rejects(() => as(USERS.vn, "update public.order_items set price_status = 'NOT_PRICED' where id = $1", [item])));
  await as(USERS.vn, "select public.reopen_item_price($1)", [item]);
  check("báo giá lại: mục về Chờ báo giá", (await as(USERS.vn, "select 1 from public.v_quote_queue where id = $1", [item])).rows.length === 1);
  await as(USERS.vn, "select public.quote_order_items($1::jsonb)", [J([{ order_item_id: item, unit_price_vnd: 500000 }])]);
  await as(USERS.vn, "select public.respond_quote($1::uuid[], true)", [`{${item}}`]);
  check("khách đồng ý giá mới", Number((await sys("select unit_price_vnd from public.order_items where id = $1", [item]))[0].unit_price_vnd) === 500000);

  const qr = await save(USERS.vn, items.slice(0, 1));
  await as(USERS.vn, "select public.set_quotation_status($1, 'SENT')", [qr]);
  await as(USERS.vn, "select public.set_quotation_status($1, 'REJECTED', 'đắt')", [qr]);
  check("khách từ chối thì không tạo đơn được", await rejects(() => as(USERS.vn, "select public.convert_quotation($1)", [qr])));
  await as(USERS.vn, "select public.set_quotation_status($1, 'DRAFT')", [qr]);
  await save(USERS.vn, items.slice(0, 2), qr);
  check("mở lại rồi sửa được, các mục được thay mới", Number(await val(USERS.vn, "select line_count from public.v_quotation_summary where id = $1", [qr])) === 2);

  console.log("Chuyến xách tay:");
  const bt = await val(USERS.jp, "select public.create_batch('Xách tay', null, null, 'HAND_CARRY', null)");
  await as(USERS.jp, "select public.assign_items_to_batch($1::uuid[], $2)", [`{${item}}`, bt]);
  await as(USERS.jp, "select public.set_order_items_status($1::uuid[], 'PACKED')", [`{${item}}`]);
  const ship = () => as(USERS.jp, "select public.set_order_items_status($1::uuid[], 'SHIPPED')", [`{${item}}`]);
  check("chưa có tên người xách thì chưa gửi được", await rejects(ship));
  await as(USERS.jp, "update public.batches set courier_name = 'Chị Lan' where id = $1", [bt]);
  await ship();
  check("có tên người xách thì gửi được, không cần mã vận đơn", (await st(item)).status === "SHIPPED");
  check("hình thức lạ bị từ chối", await rejects(() => as(USERS.jp, "select public.create_batch('x', null, null, 'ROCKET', null)")));

  console.log("Người phụ trách:");
  const mk = (u, owner = null) => val(u, "select public.create_sales_order($1, null, null, 'zalo', null, null, $2::jsonb, $3)",
    [cust, J([{ requested_text: "x", variant_id: variant, qty: 1 }]), owner]);
  const so2 = await mk(USERS.vn, USERS.jp);
  const people = async (id) => (await sys("select owner_id, created_by from public.sales_orders where id = $1", [id]))[0];
  check("giao cho người khác: phụ trách ≠ người tạo", (await people(so2)).owner_id === USERS.jp && (await people(so2)).created_by === USERS.vn);
  const so3 = await mk(USERS.vn);
  check("bỏ trống: người tạo phụ trách", (await people(so3)).owner_id === USERS.vn);
  await as(USERS.vn, "update public.sales_orders set owner_id = $2, created_by = $2 where id = $1", [so3, USERS.super]);
  check("đổi được người phụ trách, không đổi được người tạo", (await people(so3)).owner_id === USERS.super && (await people(so3)).created_by === USERS.vn);
  check("người phụ trách không tồn tại bị từ chối", await rejects(() => mk(USERS.vn, "00000000-0000-4000-8000-00000000dead")));

  console.log("Huỷ / xoá đơn:");
  const del = (u, id) => as(u, "select public.delete_cancelled_order($1)", [id]);
  const cancel = async (u, id) => as(u, "select public.set_order_items_status((select array_agg(id) from public.order_items where sales_order_id = $1), 'CANCELLED', 'khách đổi ý')", [id]);
  check("đơn chưa huỷ thì Super Admin cũng không xoá được", await rejects(() => del(USERS.super, so2)));
  await cancel(USERS.jp, so2);
  check("admin_jp huỷ được đơn, đơn vẫn còn", (await sys("select status from public.sales_orders where id = $1", [so2]))[0]?.status === "CANCELLED");
  check("admin thường không xoá được đơn đã huỷ", await rejects(() => del(USERS.vn, so2)) && await rejects(() => del(USERS.jp, so2)));
  await del(USERS.super, so2);
  check("Super Admin xoá được đơn đã huỷ cùng các mục",
    (await sys("select 1 from public.sales_orders where id = $1", [so2])).length === 0
      && (await sys("select 1 from public.order_items where sales_order_id = $1", [so2])).length === 0);
  check("nhật ký còn giữ đơn và mục đã xoá",
    (await sys("select 1 from public.audit_logs where action = 'DELETE' and record_id = $1 and changed_by = $2", [so2, USERS.super])).length === 1
      && (await sys("select 1 from public.audit_logs where action = 'DELETE' and table_name = 'order_items' and old_data->>'sales_order_id' = $1", [so2])).length === 1);

  const so4 = await mk(USERS.vn);
  const it4 = (await sys("select id from public.order_items where sales_order_id = $1", [so4]))[0].id;
  const po4 = await val(USERS.jp, "select public.create_purchase(null, null, null, $1::jsonb)", [J([{ order_item_id: it4, unit_cost_jpy: 900 }])]);
  await cancel(USERS.vn, so4);
  check("hàng đã mua, đơn mua còn hiệu lực: không xoá được", await rejects(() => del(USERS.super, so4)));
  await as(USERS.jp, "select public.cancel_purchase($1, 'trả lại cửa hàng')", [po4]);
  const pay = await val(USERS.vn, "select public.record_payment($1, 50000, 'deposit', 'cash', null, null, null, $2::jsonb)", [cust, J([{ sales_order_id: so4, amount_vnd: 50000 }])]).catch((e) => e.message);
  if (/^[0-9a-f-]{36}$/.test(String(pay))) {
    check("còn khoản thu: không xoá được", await rejects(() => del(USERS.super, so4)));
    await as(USERS.vn, "select public.cancel_payment($1, 'hoàn cọc')", [pay]);
  } else check("ghi được cọc để thử", false, String(pay));
  await del(USERS.super, so4);
  check("huỷ đơn mua + phiếu thu rồi thì xoá được, đơn mua đã huỷ vẫn còn",
    (await sys("select 1 from public.sales_orders where id = $1", [so4])).length === 0
      && (await sys("select order_item_id from public.purchase_items where purchase_id = $1", [po4]))[0]?.order_item_id === null);
  check("không xoá thẳng được phân bổ / đơn", (await as(USERS.super, "delete from public.sales_orders returning id").then((r) => r.rows.length, () => 0)) === 0);

  console.log("Xác minh email:");
  check("người dùng không tự đánh dấu đã xác minh", await rejects(() => as(USERS.vn, "update public.profiles set email_verified_at = now() where id = $1", [USERS.vn])));
  await sys("update public.profiles set email_verified_at = now() where id = $1", [USERS.vn]);
  check("hệ thống đánh dấu được", (await sys("select email_verified_at from public.profiles where id = $1", [USERS.vn]))[0].email_verified_at !== null);
  check("chỉ settings.write bật được gửi email",
    (await as(USERS.vn, "update public.app_settings set value = 'true' where key = 'email_enabled' returning key")).rows.length === 0
      && (await as(USERS.super, "update public.app_settings set value = 'true' where key = 'email_enabled' returning key")).rows.length === 1);
}

/**
 * Tiền tệ giá mua (migration 20261215000100_purchase_currency.sql): số tiền giá vốn theo tiền tệ của
 * chứng từ, hệ số quy đổi chốt vào fx_rate_jpy_vnd (VND → 1, JPY → tỷ giá). Cước JPY luôn dùng tỷ giá thật.
 */
async function purchaseCurrencyChecks(db, as, rejects) {
  const sys = async (sql, p = []) => {
    await db.query("select set_config('request.jwt.claim.sub', '', false)");
    return (await db.query(sql, p)).rows;
  };
  const val = async (u, sql, p = []) => Object.values((await as(u, sql, p)).rows[0] ?? {})[0];
  const row = async (u, sql, p = []) => (await as(u, sql, p)).rows[0];
  const N = (v) => (v === null || v === undefined ? null : Number(v));
  const J = JSON.stringify;
  const setCur = async (u, v) =>
    (await as(u, "update public.app_settings set value = $1::jsonb where key = 'purchase_currency' returning key", [J(v)])).rows.length;

  console.log("Tiền tệ giá mua · cài đặt:");
  check("chế độ JPY (db-check đặt sau seed): cost_currency() / cost_fx_rate() theo đó",
    (await val(USERS.vn, "select public.cost_currency()")) === "JPY"
      && N(await val(USERS.vn, "select public.cost_fx_rate()")) === N(await val(USERS.vn, "select public.current_fx_rate()")));
  check("anon không gọi được cost_currency / cost_fx_rate",
    await rejects(() => as(null, "select public.cost_currency()")) && await rejects(() => as(null, "select public.cost_fx_rate()")));
  check("admin_jp (settings.fx, không có settings.write) không đổi được purchase_currency",
    (await setCur(USERS.jp, "VND")) === 0
      && (await sys("select value #>> '{}' as v from public.app_settings where key = 'purchase_currency'"))[0].v === "JPY");
  check("admin_vn (settings.markup) không đổi được purchase_currency", (await setCur(USERS.vn, "VND")) === 0);
  check("giá trị lạ bị từ chối (USD, số)",
    await rejects(() => setCur(USERS.super, "USD"))
      && await rejects(() => as(USERS.super, "update public.app_settings set value = '1' where key = 'purchase_currency'")));
  check("Super Admin đổi được purchase_currency, có lịch sử", (await setCur(USERS.super, "VND")) === 1
    && (await sys("select new_value #>> '{}' as v, changed_by from public.app_settings_history where key = 'purchase_currency' order by id desc limit 1"))[0]?.changed_by === USERS.super);
  await sys("delete from public.app_settings where key = 'purchase_currency'");
  const missingCur = await val(USERS.vn, "select public.cost_currency()");
  const missingFx = N(await val(USERS.vn, "select public.cost_fx_rate()"));
  await sys("insert into public.app_settings (key, value) values ('purchase_currency', '\"VND\"')");
  check("thiếu cài đặt thì coi là VND (hệ số 1)", missingCur === "VND" && missingFx === 1, `${missingCur} ${missingFx}`);

  // Chuẩn bị: tỷ giá 170, đơn vị vận chuyển mặc định tính cước bằng JPY, sản phẩm 100 g, khách lãi 20%.
  await sys("update public.app_settings set value = '170' where key = 'fx_rate_jpy_vnd'");
  const oldCarrier = (await sys("select value from public.app_settings where key = 'default_carrier_id'"))[0].value;
  const carrier = (await sys("insert into public.carriers (name, rate_per_kg, rate_currency) values ('Cước yên', 2000, 'JPY') returning id"))[0].id;
  await sys("update public.app_settings set value = to_jsonb($1::text) where key = 'default_carrier_id'", [carrier]);
  const product = (await sys("insert into public.products (name_vi) values ('Sản phẩm thử tiền tệ') returning id"))[0].id;
  const variant = (await sys("insert into public.product_variants (product_id, weight_g) values ($1, 100) returning id", [product]))[0].id;
  const cust = (await sys("insert into public.customers (code, name, markup_pct) values ('CUR-CUST', 'Khách tiền tệ', 20) returning id"))[0].id;
  const vendor = (await sys("select id from public.vendors where is_active order by name limit 1"))[0].id;
  const settings = (await sys(`select public.setting_numeric('default_packing_per_unit_vnd') as pack,
                                      public.setting_numeric('price_rounding_vnd') as step`))[0];
  const pack = N(settings.pack) ?? 10000;
  const step = N(settings.step) ?? 5000;
  const ship = Math.round(0.1 * 2000 * 170); // cước JPY × tỷ giá thật = 34.000 ₫
  const expected = (costVnd) => Math.ceil(((costVnd + ship + pack) * 1.2) / step) * step;
  const newItem = async () => {
    const so = await val(USERS.vn, "select public.create_sales_order($1, null, null, 'zalo', null, null, $2::jsonb)",
      [cust, J([{ requested_text: "thử tiền tệ", variant_id: variant, qty: 1 }])]);
    const it = (await sys("select id, status from public.order_items where sales_order_id = $1", [so]))[0];
    if (it.status === "WISHLIST") await as(USERS.vn, "select public.set_order_items_status($1::uuid[], 'CONFIRMED')", [`{${it.id}}`]);
    return it.id;
  };
  const costOf = async (id) =>
    (await sys(`select c.unit_cost_jpy, c.fx_rate_jpy_vnd, c.currency, c.suggested_unit_price_vnd, c.est_unit_shipping_vnd
                from public.order_item_costs c where c.order_item_id = $1`, [id]))[0];

  console.log("Tiền tệ giá mua · chế độ VND:");
  const itV = await newItem();
  const poV = await val(USERS.jp, "select public.create_purchase($1, null, 'mua VND', $2::jsonb)",
    [vendor, J([{ order_item_id: itV, unit_cost: 300000 }])]);
  const headV = (await sys("select fx_rate_jpy_vnd, currency from public.purchases where id = $1", [poV]))[0];
  check("phiếu mua VND: hệ số 1, currency VND", N(headV?.fx_rate_jpy_vnd) === 1 && headV?.currency === "VND", J(headV));
  const cV = await costOf(itV);
  check("giá vốn dòng: 300.000, hệ số 1, currency VND",
    N(cV?.unit_cost_jpy) === 300000 && N(cV?.fx_rate_jpy_vnd) === 1 && cV?.currency === "VND", J(cV));
  check("cước ước tính từ đơn vị JPY vẫn dùng tỷ giá thật (34.000 ₫)", N(cV?.est_unit_shipping_vnd) === ship, J(cV));
  check(`giá gợi ý = ceil((300.000 + ${ship} + ${pack}) × 1,2 / ${step}) × ${step}`,
    N(cV?.suggested_unit_price_vnd) === expected(300000), `${cV?.suggested_unit_price_vnd} ≠ ${expected(300000)}`);
  const detV = await row(USERS.vn, "select unit_cost_vnd, cost_currency from public.v_order_item_details where id = $1", [itV]);
  check("v_order_item_details: giá vốn VND = 300.000, cost_currency VND",
    N(detV?.unit_cost_vnd) === 300000 && detV?.cost_currency === "VND", J(detV));
  const viewerDet = await row(USERS.viewer, "select unit_cost_jpy, cost_currency from public.v_order_item_details where id = $1", [itV]);
  check("thiếu finance.view_cost: cost_currency NULL như giá vốn",
    viewerDet?.unit_cost_jpy === null && viewerDet?.cost_currency === null, J(viewerDet));
  const pic = await row(USERS.jp, "select c.unit_cost_jpy, c.cost_currency from public.v_purchase_item_costs c where c.purchase_id = $1", [poV]);
  check("v_purchase_item_costs: cost_currency VND", N(pic?.unit_cost_jpy) === 300000 && pic?.cost_currency === "VND", J(pic));
  const hist = await row(USERS.jp, "select last_unit_cost_jpy, cost_currency from public.v_variant_vendor_history where variant_id = $1 and vendor_id = $2", [variant, vendor]);
  check("v_variant_vendor_history: cost_currency VND", N(hist?.last_unit_cost_jpy) === 300000 && hist?.cost_currency === "VND", J(hist));
  const ref = await row(USERS.jp, "select ref_cost_jpy, ref_cost_currency from public.variant_ref_costs($1::uuid[])", [`{${variant}}`]);
  check("giá vốn tham khảo ghi kèm tiền tệ VND", N(ref?.ref_cost_jpy) === 300000 && ref?.ref_cost_currency === "VND", J(ref));
  const hintV = await row(USERS.vn, "select * from public.quotation_price_hint($1, $2, 300000)", [cust, variant]);
  const hintRef = await row(USERS.vn, "select * from public.quotation_price_hint($1, $2)", [cust, variant]);
  check("gợi ý giá báo giá (VND): giá nhập và giá tham khảo cùng công thức, cước tỷ giá thật",
    N(hintV?.suggested_unit_price_vnd) === expected(300000) && N(hintRef?.suggested_unit_price_vnd) === expected(300000)
      && hintRef?.ref_cost_currency === "VND", J({ hintV, hintRef }));
  const saveQt = (cost) => val(USERS.vn, "select public.save_quotation(null, $1, null, null, null, 'zalo', 0, null, $2::jsonb)",
    [cust, J([{ requested_text: "báo giá tiền tệ", variant_id: variant, qty: 1, est_unit_cost_jpy: cost }])]);
  const qtCur = async (qt) =>
    (await row(USERS.vn, "select est_unit_cost_jpy, cost_currency from public.v_quotation_items where quotation_id = $1", [qt]));
  const qtV = await qtCur(await saveQt(250000));
  check("mục báo giá lưu ở chế độ VND: cost_currency VND", N(qtV?.est_unit_cost_jpy) === 250000 && qtV?.cost_currency === "VND", J(qtV));
  check("báo giá: giá vốn dự kiến lẻ bị từ chối bằng thông báo không gắn JPY", await rejects(() => saveQt(1.5)));
  console.log("Tiền tệ giá mua · chặn giá nhập theo tiền tệ cũ (p_currency):");
  const staleMsg = "Tiền tệ giá mua vừa được đổi; hãy tải lại trang và nhập lại giá";
  const errMsg = async (fn) => {
    try { await fn(); return null; } catch (e) { return String(e?.message ?? e); }
  };
  const itS = await newItem();
  const stalePo = await errMsg(() => as(USERS.jp, "select public.create_purchase(null, null, null, $1::jsonb, 'JPY')",
    [J([{ order_item_id: itS, unit_cost: 1000 }])]));
  check("create_purchase: p_currency JPY khi đang ở chế độ VND bị từ chối, dòng vẫn Đã chốt",
    stalePo?.includes(staleMsg) === true
      && (await sys("select status from public.order_items where id = $1", [itS]))[0]?.status === "CONFIRMED", stalePo ?? "không lỗi");
  const okPoCur = await val(USERS.jp, "select public.create_purchase(null, null, null, $1::jsonb, 'VND')",
    [J([{ order_item_id: itS, unit_cost: 1000 }])]);
  check("create_purchase: p_currency VND khớp chế độ thì tạo được phiếu VND",
    (await sys("select currency from public.purchases where id = $1", [okPoCur]))[0]?.currency === "VND");
  const qtItems = J([{ requested_text: "báo giá p_currency", variant_id: variant, qty: 1, est_unit_cost_jpy: 1000 }]);
  const staleQt = await errMsg(() => as(USERS.vn,
    "select public.save_quotation(null, $1, null, null, null, 'zalo', 0, null, $2::jsonb, 'JPY')", [cust, qtItems]));
  check("save_quotation: p_currency JPY khi đang ở chế độ VND bị từ chối", staleQt?.includes(staleMsg) === true, staleQt ?? "không lỗi");
  const okQt = await val(USERS.vn,
    "select public.save_quotation(null, $1, null, null, null, 'zalo', 0, null, $2::jsonb, 'VND')", [cust, qtItems]);
  check("save_quotation: p_currency VND khớp chế độ thì lưu được, mục ghi VND",
    (await qtCur(okQt))?.cost_currency === "VND");
  check("chỉ còn một bản create_purchase / save_quotation (bản cũ đã drop)",
    N((await sys(`select count(*) as c from pg_proc
                  where pronamespace = 'public'::regnamespace and proname in ('create_purchase', 'save_quotation')`))[0].c) === 2);

  // Mục để thử chuyển hàng tồn: mua ở chế độ VND, chuyển sau khi đã đổi sang JPY.
  const itT = await newItem();
  await as(USERS.jp, "select public.create_purchase(null, null, null, $1::jsonb)", [J([{ order_item_id: itT, unit_cost: 120000 }])]);

  console.log("Tiền tệ giá mua · chế độ VND · chặn ghi lệch:");
  check("admin_jp chèn thẳng phiếu mua tiền tệ JPY khi đang ở chế độ VND: bị từ chối",
    await rejects(() => as(USERS.jp, "insert into public.purchases (vendor_id, currency) values ($1, 'JPY')", [vendor])));
  check("admin_jp chèn phiếu VND với hệ số 170: bị từ chối",
    await rejects(() => as(USERS.jp, "insert into public.purchases (vendor_id, currency, fx_rate_jpy_vnd) values ($1, 'VND', 170)", [vendor])));
  const okPo = await row(USERS.jp, "insert into public.purchases (vendor_id, currency) values ($1, 'VND') returning id, fx_rate_jpy_vnd", [vendor]);
  check("phiếu VND để mặc định hệ số: hệ số 1, được chấp nhận", N(okPo?.fx_rate_jpy_vnd) === 1, J(okPo));
  check("không sửa được tiền tệ đã chốt trên phiếu",
    await rejects(() => as(USERS.jp, "update public.purchases set currency = 'JPY' where id = $1", [poV])));
  check("không ghi thẳng được tiền tệ giá vốn dòng đơn",
    await rejects(() => as(USERS.jp, "update public.order_item_costs set currency = 'JPY' where order_item_id = $1", [itV])));

  console.log("Tiền tệ giá mua · chế độ JPY (như trước):");
  check("Super Admin chuyển về JPY", (await setCur(USERS.super, "JPY")) === 1);
  const itJ = await newItem();
  const poJ = await val(USERS.jp, "select public.create_purchase($1, null, 'mua JPY', $2::jsonb)",
    [vendor, J([{ order_item_id: itJ, unit_cost_jpy: 2000 }])]);
  const headJ = (await sys("select fx_rate_jpy_vnd, currency from public.purchases where id = $1", [poJ]))[0];
  check("phiếu mua JPY: chốt tỷ giá 170, currency JPY", N(headJ?.fx_rate_jpy_vnd) === 170 && headJ?.currency === "JPY", J(headJ));
  const cJ = await costOf(itJ);
  check("giá vốn dòng JPY: ¥2.000 × 170, currency JPY, giá gợi ý cùng công thức",
    N(cJ?.unit_cost_jpy) === 2000 && N(cJ?.fx_rate_jpy_vnd) === 170 && cJ?.currency === "JPY"
      && N(cJ?.suggested_unit_price_vnd) === expected(340000), J(cJ));
  const detJ = await row(USERS.vn, "select unit_cost_vnd, cost_currency from public.v_order_item_details where id = $1", [itJ]);
  check("v_order_item_details JPY: giá vốn VND = 340.000", N(detJ?.unit_cost_vnd) === 340000 && detJ?.cost_currency === "JPY", J(detJ));
  check("dòng mua ở chế độ VND giữ nguyên số đã chốt sau khi đổi chế độ",
    N((await row(USERS.vn, "select unit_cost_vnd from public.v_order_item_details where id = $1", [itV]))?.unit_cost_vnd) === 300000);
  const hintJ = await row(USERS.vn, "select * from public.quotation_price_hint($1, $2, 2000)", [cust, variant]);
  check("gợi ý giá báo giá (JPY): ¥ × tỷ giá", N(hintJ?.suggested_unit_price_vnd) === expected(340000), J(hintJ));
  check("admin_jp chèn thẳng phiếu VND khi đang ở chế độ JPY: bị từ chối",
    await rejects(() => as(USERS.jp, "insert into public.purchases (vendor_id, currency, fx_rate_jpy_vnd) values ($1, 'VND', 1)", [vendor])));
  const qtJ = await qtCur(await saveQt(1500));
  check("mục báo giá lưu ở chế độ JPY: cost_currency JPY", N(qtJ?.est_unit_cost_jpy) === 1500 && qtJ?.cost_currency === "JPY", J(qtJ));

  console.log("Tiền tệ giá mua · chuyển hàng tồn:");
  await as(USERS.vn, "select public.quote_order_items($1::jsonb)", [J([{ order_item_id: itT, unit_price_vnd: 200000 }])]);
  await as(USERS.vn, "select public.respond_quote($1::uuid[], false, 'đắt')", [`{${itT}}`]);
  const other = (await sys("insert into public.customers (code, name) values ('CUR-OTHER', 'Khách nhận tiền tệ') returning id"))[0].id;
  const moved = await val(USERS.vn, "select public.transfer_stock_item($1, 1, null, $2, null)", [itT, other]);
  const cT = await costOf(moved);
  check("chuyển hàng tồn mua bằng VND khi đang ở chế độ JPY: dòng mới giữ currency VND, hệ số 1",
    N(cT?.unit_cost_jpy) === 120000 && N(cT?.fx_rate_jpy_vnd) === 1 && cT?.currency === "VND", J(cT));
  check("giá gợi ý dòng mới dùng hệ số đã chốt (không dùng tỷ giá hiện hành)",
    N(cT?.suggested_unit_price_vnd) === expected(120000), `${cT?.suggested_unit_price_vnd} ≠ ${expected(120000)}`);

  console.log("Tiền tệ giá mua · huỷ phiếu:");
  await as(USERS.jp, "select public.cancel_purchase($1, 'thử huỷ')", [poV]);
  const cleared = await costOf(itV);
  check("huỷ phiếu mua xoá cả tiền tệ giá vốn", cleared?.unit_cost_jpy === null && cleared?.currency === null, J(cleared));

  console.log("Tiền tệ giá mua · ghi giá vốn tham khảo cần finance.view_cost:");
  const refOf = async () =>
    (await sys("select ref_cost_jpy, ref_cost_currency from public.product_variants where id = $1", [variant]))[0];
  const hasPermJp = async (p) => (await val(USERS.jp, "select public.has_permission($1)", [p])) === true;
  await sys("update public.product_variants set ref_cost_jpy = 1000, ref_cost_currency = 'JPY' where id = $1", [variant]);
  await sys(`delete from public.role_permissions where permission_code = 'finance.view_cost'
             and role_id = (select id from public.roles where code = 'admin_jp')`);
  try {
    check("gỡ quyền: admin_jp có product.write, không còn finance.view_cost",
      (await hasPermJp("product.write")) && !(await hasPermJp("finance.view_cost")));
    check("thiếu view_cost: không sửa được ref_cost_jpy",
      (await errMsg(() => as(USERS.jp, "update public.product_variants set ref_cost_jpy = 5 where id = $1", [variant])))?.includes("finance.view_cost") === true);
    check("thiếu view_cost: không sửa được ref_cost_currency",
      (await errMsg(() => as(USERS.jp, "update public.product_variants set ref_cost_currency = 'VND' where id = $1", [variant])))?.includes("finance.view_cost") === true);
    check("thiếu view_cost: không xoá được ref_cost_jpy",
      (await errMsg(() => as(USERS.jp, "update public.product_variants set ref_cost_jpy = null where id = $1", [variant])))?.includes("finance.view_cost") === true);
    check("thiếu view_cost: không tạo được biến thể có giá vốn tham khảo",
      (await errMsg(() => as(USERS.jp, "insert into public.product_variants (product_id, label, ref_cost_jpy) values ($1, 'thử gv', 10)", [product])))?.includes("finance.view_cost") === true);
    check("thiếu view_cost: vẫn sửa được cột khác của biến thể (cân nặng)",
      (await as(USERS.jp, "update public.product_variants set weight_g = 120 where id = $1 returning id", [variant])).rows.length === 1);
    const r0 = await refOf();
    check("giá vốn tham khảo giữ nguyên sau các lần bị từ chối",
      N(r0?.ref_cost_jpy) === 1000 && r0?.ref_cost_currency === "JPY", J(r0));
  } finally {
    await sys(`insert into public.role_permissions (role_id, permission_code)
               select id, 'finance.view_cost' from public.roles where code = 'admin_jp' on conflict do nothing`);
  }
  check("có view_cost: sửa được ref_cost_jpy, tiền tệ đóng dấu theo chế độ hiện hành (JPY)",
    (await as(USERS.jp, "update public.product_variants set ref_cost_jpy = 1200 where id = $1 returning id", [variant])).rows.length === 1
      && (await refOf())?.ref_cost_currency === "JPY");
  check("có view_cost: sửa được ref_cost_currency",
    (await as(USERS.jp, "update public.product_variants set ref_cost_currency = 'VND' where id = $1 returning id", [variant])).rows.length === 1
      && (await refOf())?.ref_cost_currency === "VND");
  await as(USERS.jp, "update public.product_variants set weight_g = 100 where id = $1", [variant]);
  check("sửa cột khác không đóng dấu lại tiền tệ giá vốn tham khảo (giữ VND dù đang ở chế độ JPY)",
    (await refOf())?.ref_cost_currency === "VND");
  await as(USERS.jp, "update public.product_variants set ref_cost_currency = null where id = $1", [variant]);
  check("xoá tiền tệ mà số tiền không đổi: giữ tiền tệ cũ", (await refOf())?.ref_cost_currency === "VND");
  await as(USERS.jp, "update public.product_variants set ref_cost_jpy = 1300 where id = $1", [variant]);
  check("số tiền đổi không ghi kèm tiền tệ: đóng dấu chế độ hiện hành (JPY)", (await refOf())?.ref_cost_currency === "JPY");

  // Trả lại trạng thái cho các kiểm tra khác (seed dev dùng JPY).
  await sys("update public.app_settings set value = $1::jsonb where key = 'default_carrier_id'", [J(oldCarrier)]);
}

/**
 * Xoá hẳn dữ liệu gốc chưa chứng từ nào dùng (migration 20261215000200_master_data_delete.sql):
 * quyền product/customer/vendor/carrier.delete (chỉ Super Admin), từ chối khi đã có chứng từ,
 * ghi bản chụp vào nhật ký, chặn DELETE thẳng từ app.
 */
async function masterDataDeleteChecks(db, as, rejects) {
  const sys = async (sql, p = []) => {
    await db.query("select set_config('request.jwt.claim.sub', '', false)");
    return (await db.query(sql, p)).rows;
  };
  const val = async (u, sql, p = []) => Object.values((await as(u, sql, p)).rows[0] ?? {})[0];
  const J = JSON.stringify;
  const errMsg = async (fn) => {
    try { await fn(); return null; } catch (e) { return String(e?.message ?? e); }
  };
  const exists = async (table, id) => (await sys(`select 1 from public.${table} where id = $1`, [id])).length === 1;
  const audit = async (table, id) =>
    (await sys("select changed_by, old_data from public.audit_logs where table_name = $1 and record_id = $2 and action = 'DELETE'", [table, id]));
  const rpc = (u, fn, id) => as(u, `select public.${fn}($1) as n`, [id]);

  // Dữ liệu chưa dùng
  const prod = (await sys("insert into public.products (name_vi) values ('Sản phẩm thử xoá') returning id"))[0].id;
  const v1 = (await sys("insert into public.product_variants (product_id, label) values ($1, 'A') returning id", [prod]))[0].id;
  const v2 = (await sys("insert into public.product_variants (product_id, label) values ($1, 'B') returning id", [prod]))[0].id;
  await sys("insert into public.product_aliases (variant_id, alias) values ($1, 'thử xoá a'), ($2, 'thử xoá b')", [v1, v2]);
  const cust = (await sys("insert into public.customers (code, name) values ('DEL-C1', 'Khách thử xoá') returning id"))[0].id;
  await sys("insert into public.customer_addresses (customer_id, address) values ($1, 'Hà Nội'), ($1, 'Đà Nẵng')", [cust]);
  const vend = (await sys("insert into public.vendors (name) values ('Người bán thử xoá') returning id"))[0].id;
  const carr = (await sys("insert into public.carriers (name) values ('Đơn vị thử xoá') returning id"))[0].id;
  const unused = [["delete_product", prod], ["delete_customer", cust], ["delete_vendor", vend], ["delete_carrier", carr]];

  console.log("Xoá dữ liệu gốc · quyền:");
  const perms = await sys(`select p.code, p.module, array_agg(r.code order by r.code) filter (where r.code is not null) as roles
                           from public.permissions p
                           left join public.role_permissions rp on rp.permission_code = p.code
                           left join public.roles r on r.id = rp.role_id
                           where p.code like '%.delete' and p.code <> 'order.delete'
                           group by p.code, p.module order by p.code`);
  check("4 quyền xoá theo module, chỉ cấp cho super_admin",
    J(perms.map((r) => [r.code, r.module, r.roles])) === J([
      ["carrier.delete", "carrier", ["super_admin"]], ["customer.delete", "customer", ["super_admin"]],
      ["product.delete", "product", ["super_admin"]], ["vendor.delete", "vendor", ["super_admin"]]]), J(perms));
  for (const [fn, id] of unused) {
    const jp = await errMsg(() => rpc(USERS.jp, fn, id));
    const vn = await errMsg(() => rpc(USERS.vn, fn, id));
    check(`admin_jp / admin_vn không gọi được ${fn} (thiếu quyền)`,
      /Bạn không có quyền \w+\.delete/.test(jp ?? "") && /Bạn không có quyền \w+\.delete/.test(vn ?? ""), `${jp} | ${vn}`);
    check(`anon không gọi được ${fn}`, await rejects(() => rpc(null, fn, id)));
  }
  check("không ai bị từ chối làm mất dữ liệu",
    (await exists("products", prod)) && (await exists("customers", cust)) && (await exists("vendors", vend)) && (await exists("carriers", carr)));

  console.log("Xoá dữ liệu gốc · chặn DELETE thẳng:");
  for (const [table, id] of [["products", prod], ["product_variants", v1], ["customers", cust], ["vendors", vend], ["carriers", carr]]) {
    // Có quyền *.write thì guard chặn; thiếu quyền (admin_jp với khách hàng) thì RLS lọc còn 0 dòng.
    const blocked = async (u) => {
      try {
        const r = await as(u, `delete from public.${table} where id = $1 returning id`, [id]);
        return r.rows.length === 0 ? "0 dòng" : null;
      } catch (e) {
        return String(e?.message ?? e).includes("Không xoá thẳng được dữ liệu gốc") ? "guard" : null;
      }
    };
    const res = [await blocked(USERS.jp), await blocked(USERS.vn), await blocked(USERS.super)];
    check(`${table}: admin_jp / admin_vn / Super Admin không xoá thẳng được`,
      res.every(Boolean) && res[2] === "guard" && (await exists(table, id)), J(res));
  }
  const addr = (await sys("insert into public.customer_addresses (customer_id, address) values ($1, 'Xoá lẻ') returning id", [cust]))[0].id;
  check("địa chỉ vẫn xoá lẻ được như trước (customer.write)",
    (await as(USERS.vn, "delete from public.customer_addresses where id = $1 returning id", [addr])).rows.length === 1);

  console.log("Xoá dữ liệu gốc · không tìm thấy:");
  const ghost = "00000000-0000-4000-8000-00000000beef";
  for (const [fn, msg] of [["delete_product", "Không tìm thấy sản phẩm"], ["delete_customer", "Không tìm thấy khách hàng"],
    ["delete_vendor", "Không tìm thấy người bán"], ["delete_carrier", "Không tìm thấy đơn vị vận chuyển"]]) {
    const m = await errMsg(() => rpc(USERS.super, fn, ghost));
    check(`${fn}: id lạ → "${msg}"`, m === msg, m ?? "không lỗi");
  }

  console.log("Xoá dữ liệu gốc · xoá bản ghi chưa dùng:");
  check("delete_product trả tên sản phẩm", (await val(USERS.super, "select public.delete_product($1)", [prod])) === "Sản phẩm thử xoá");
  check("sản phẩm, biến thể, bí danh đã xoá",
    !(await exists("products", prod)) && !(await exists("product_variants", v1)) && !(await exists("product_variants", v2))
      && (await sys("select 1 from public.product_aliases where variant_id in ($1, $2)", [v1, v2])).length === 0);
  const aliasAudit = await sys("select 1 from public.audit_logs where table_name = 'product_aliases' and action = 'DELETE' and old_data->>'variant_id' in ($1, $2)", [v1, v2]);
  const pa = await audit("products", prod);
  check("nhật ký giữ bản chụp sản phẩm, 2 biến thể, 2 bí danh, đúng người xoá",
    pa.length === 1 && pa[0].changed_by === USERS.super && pa[0].old_data?.name_vi === "Sản phẩm thử xoá"
      && (await audit("product_variants", v1)).length === 1 && (await audit("product_variants", v2)).length === 1 && aliasAudit.length === 2);

  check("delete_customer trả tên khách", (await val(USERS.super, "select public.delete_customer($1)", [cust])) === "Khách thử xoá");
  check("khách và địa chỉ đã xoá, nhật ký giữ khách + 2 địa chỉ",
    !(await exists("customers", cust))
      && (await sys("select 1 from public.customer_addresses where customer_id = $1", [cust])).length === 0
      && (await audit("customers", cust))[0]?.changed_by === USERS.super
      && (await sys("select 1 from public.audit_logs where table_name = 'customer_addresses' and action = 'DELETE' and old_data->>'customer_id' = $1", [cust])).length === 2);

  check("delete_vendor trả tên, người bán đã xoá, có nhật ký",
    (await val(USERS.super, "select public.delete_vendor($1)", [vend])) === "Người bán thử xoá"
      && !(await exists("vendors", vend)) && (await audit("vendors", vend)).length === 1);
  check("delete_carrier trả tên, đơn vị đã xoá, có nhật ký",
    (await val(USERS.super, "select public.delete_carrier($1)", [carr])) === "Đơn vị thử xoá"
      && !(await exists("carriers", carr)) && (await audit("carriers", carr)).length === 1);

  console.log("Xoá dữ liệu gốc · từ chối khi đã có chứng từ:");
  const auditCount = async () => Number((await sys(`select count(*) as n from public.audit_logs where action = 'DELETE'
    and table_name in ('products', 'product_variants', 'product_aliases', 'customers', 'customer_addresses', 'vendors', 'carriers')`))[0].n);
  const before = await auditCount();
  // Sản phẩm mẫu Elixir nằm trong đơn mẫu của seed.
  const usedProd = (await sys(`select p.id, p.name_vi, so.so_number from public.products p
                               join public.product_variants pv on pv.product_id = p.id
                               join public.order_items oi on oi.variant_id = pv.id
                               join public.sales_orders so on so.id = oi.sales_order_id
                               where p.name_vi = 'Kem chống nắng Elixir Tone up hồng' order by so.so_number limit 1`))[0];
  const mProd = await errMsg(() => rpc(USERS.super, "delete_product", usedProd.id));
  check("sản phẩm đã có trong đơn bán: báo số chứng từ, gợi ý ngừng bán",
    mProd === `Sản phẩm "${usedProd.name_vi}" đã có trong chứng từ ${usedProd.so_number} nên không xoá được; hãy ngừng bán`
      && (await exists("products", usedProd.id)), mProd ?? "không lỗi");

  const usedCust = (await sys(`select c.id, c.name, so.so_number from public.customers c
                               join public.sales_orders so on so.customer_id = c.id
                               where c.name = 'Khách mẫu A' order by so.so_number limit 1`))[0];
  const mCust = await errMsg(() => rpc(USERS.super, "delete_customer", usedCust.id));
  check("khách đã có đơn bán: báo số chứng từ, gợi ý ngừng giao dịch",
    mCust === `Khách hàng "${usedCust.name}" đã có trong chứng từ ${usedCust.so_number} nên không xoá được; hãy chuyển sang ngừng giao dịch`
      && (await exists("customers", usedCust.id)), mCust ?? "không lỗi");

  const usedVend = (await sys(`select v.id, v.name, po.po_number from public.vendors v
                               join public.purchases po on po.vendor_id = v.id order by po.po_number limit 1`))[0];
  const mVend = await errMsg(() => rpc(USERS.super, "delete_vendor", usedVend.id));
  check("người bán đã có đơn mua: báo số chứng từ, gợi ý ngừng dùng",
    mVend === `Người bán "${usedVend.name}" đã có trong chứng từ ${usedVend.po_number} nên không xoá được; hãy chuyển sang ngừng dùng`
      && (await exists("vendors", usedVend.id)), mVend ?? "không lỗi");

  const defCarr = (await sys(`select c.id, c.name from public.carriers c
                              where c.id::text = (select value #>> '{}' from public.app_settings where key = 'default_carrier_id')`))[0];
  const mDef = await errMsg(() => rpc(USERS.super, "delete_carrier", defCarr.id));
  check("đơn vị vận chuyển mặc định: không xoá được",
    mDef === `Đơn vị vận chuyển "${defCarr.name}" đang là đơn vị mặc định để ước tính cước; hãy chọn đơn vị mặc định khác trước khi xoá`
      && (await exists("carriers", defCarr.id)), mDef ?? "không lỗi");

  const carr2 = (await sys("insert into public.carriers (name) values ('Đơn vị có chuyến') returning id"))[0].id;
  const bt = await val(USERS.jp, "select public.create_batch('Chuyến thử xoá đơn vị', $1, null)", [carr2]);
  const btCode = (await sys("select code from public.batches where id = $1", [bt]))[0].code;
  const mCarr = await errMsg(() => rpc(USERS.super, "delete_carrier", carr2));
  check("đơn vị vận chuyển đã có chuyến hàng: báo mã chuyến",
    mCarr === `Đơn vị vận chuyển "Đơn vị có chuyến" đã có trong chuyến hàng ${btCode} nên không xoá được; hãy chuyển sang ngừng dùng`
      && (await exists("carriers", carr2)), mCarr ?? "không lỗi");

  // Chỉ nằm trong báo giá (chưa thành đơn): vẫn là chứng từ.
  const prodQ = (await sys("insert into public.products (name_vi) values ('Sản phẩm chỉ báo giá') returning id"))[0].id;
  const varQ = (await sys("insert into public.product_variants (product_id) values ($1) returning id", [prodQ]))[0].id;
  const custQ = (await sys("insert into public.customers (code, name) values ('DEL-CQ', 'Khách chỉ báo giá') returning id"))[0].id;
  const qt = await val(USERS.vn, "select public.save_quotation(null, $1, null, null, null, 'zalo', 0, null, $2::jsonb)",
    [custQ, J([{ requested_text: "thử xoá", variant_id: varQ, qty: 1 }])]);
  const qtNo = (await sys("select qt_number from public.quotations where id = $1", [qt]))[0].qt_number;
  const mProdQ = await errMsg(() => rpc(USERS.super, "delete_product", prodQ));
  const mCustQ = await errMsg(() => rpc(USERS.super, "delete_customer", custQ));
  check("sản phẩm / khách chỉ có trong báo giá: báo số báo giá",
    mProdQ?.includes(`chứng từ ${qtNo} `) === true && mCustQ?.includes(`chứng từ ${qtNo} `) === true
      && (await exists("products", prodQ)) && (await exists("product_variants", varQ)) && (await exists("customers", custQ)),
    `${mProdQ} | ${mCustQ}`);

  const custP = (await sys("insert into public.customers (code, name) values ('DEL-CP', 'Khách chỉ có phiếu thu') returning id"))[0].id;
  await sys("insert into public.payments (customer_id, amount_vnd) values ($1, 100000)", [custP]);
  const mCustP = await errMsg(() => rpc(USERS.super, "delete_customer", custP));
  check("khách chỉ có phiếu thu: không xoá được",
    mCustP === 'Khách hàng "Khách chỉ có phiếu thu" đã có phiếu thu nên không xoá được; hãy chuyển sang ngừng giao dịch'
      && (await exists("customers", custP)), mCustP ?? "không lỗi");

  check("các lần bị từ chối không ghi nhật ký xoá dữ liệu gốc", (await auditCount()) === before);

  console.log("Xoá dữ liệu gốc · lưới an toàn khoá ngoại:");
  const vendF = (await sys("insert into public.vendors (name) values ('Người bán có khoá ngoại lạ') returning id"))[0].id;
  await sys("create table public._fk_probe (vendor_id uuid references public.vendors (id))");
  try {
    await sys("insert into public._fk_probe values ($1)", [vendF]);
    const mF = await errMsg(() => rpc(USERS.super, "delete_vendor", vendF));
    check("tham chiếu ngoài danh sách kiểm tra: báo lỗi thân thiện, không xoá, không ghi nhật ký",
      mF === "Dữ liệu này đang được chứng từ khác dùng nên không xoá được; hãy ngừng sử dụng thay vì xoá"
        && (await exists("vendors", vendF)) && (await audit("vendors", vendF)).length === 0, mF ?? "không lỗi");
  } finally {
    await sys("drop table public._fk_probe");
  }
  check("cờ ghi tin cậy không rò ra sau khi RPC lỗi",
    (await errMsg(() => as(USERS.super, "delete from public.vendors where id = $1", [vendF])))?.includes("Không xoá thẳng được") === true);
}
