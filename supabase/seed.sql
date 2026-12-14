-- =============================================================================
-- Seed CHỈ dùng cho môi trường dev local (`npx supabase db reset`).
-- Không chạy trên production. Tên người / khách hàng dưới đây là dữ liệu giả.
-- Mật khẩu chung cho 4 tài khoản demo: Hudixink@2026
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 4 người dùng demo: 1 Super Admin, 1 Admin JP, 2 Admin VN
-- -----------------------------------------------------------------------------

with demo(id, email, full_name, region, role_code) as (
  values
    ('00000000-0000-4000-8000-000000000001'::uuid, 'superadmin@hudixink.local', 'Chủ hệ thống', null,  'super_admin'),
    ('00000000-0000-4000-8000-000000000002'::uuid, 'jpadmin1@hudixink.local',   'Admin JP 1',   'JP',  'admin_jp'),
    ('00000000-0000-4000-8000-000000000003'::uuid, 'vnadmin1@hudixink.local',   'Admin VN 1',   'VN',  'admin_vn'),
    ('00000000-0000-4000-8000-000000000004'::uuid, 'vnadmin2@hudixink.local',   'Admin VN 2',   'VN',  'admin_vn')
),
ins_users as (
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change
  )
  select
    '00000000-0000-0000-0000-000000000000', d.id, 'authenticated', 'authenticated', d.email,
    extensions.crypt('Hudixink@2026', extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    jsonb_build_object('full_name', d.full_name, 'region', d.region),
    now(), now(), '', '', '', ''
  from demo d
  returning id
)
insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
select gen_random_uuid(), d.id, d.id::text,
       jsonb_build_object('sub', d.id::text, 'email', d.email, 'email_verified', true),
       'email', now(), now(), now()
from demo d
join ins_users u on u.id = d.id;

insert into public.user_roles (user_id, role_id)
select d.id, r.id
from (values
  ('00000000-0000-4000-8000-000000000001'::uuid, 'super_admin'),
  ('00000000-0000-4000-8000-000000000002'::uuid, 'admin_jp'),
  ('00000000-0000-4000-8000-000000000003'::uuid, 'admin_vn'),
  ('00000000-0000-4000-8000-000000000004'::uuid, 'admin_vn')
) as d(id, role_code)
join public.roles r on r.code = d.role_code;

-- -----------------------------------------------------------------------------
-- Dữ liệu mẫu dùng giá mua bằng yên (ví dụ PLAN §3.8: ¥1.980 × 170). Production mặc định VND
-- (migration 20261215000100); seed tạm chuyển sang JPY, cuối file chuyển lại VND.
-- -----------------------------------------------------------------------------

update public.app_settings set value = '"JPY"' where key = 'purchase_currency';

-- -----------------------------------------------------------------------------
-- Master data mẫu (lấy cảm hứng từ report-batch-1; giá là số minh hoạ)
-- -----------------------------------------------------------------------------

insert into public.brands (name, name_origin) values
  ('Elixir', 'エリクシール'),
  ('Majolica Majorca', 'マジョリカ マジョルカ'),
  ('Curel', 'キュレル'),
  ('Decorte', 'コスメデコルテ'),
  ('Keana', '毛穴撫子'),
  ('JT Lab', null);

with p as (
  insert into public.products (name_vi, name_origin, brand_id, category_id, uom, shipping_restrictions)
  select v.name_vi, v.name_origin, b.id, c.id, v.uom, v.restr::text[]
  from (values
    ('Kem chống nắng Elixir Tone up hồng', 'エリクシール トーンアップ ピンク', 'Elixir',           'cosmetics',   'tuýp', '{liquid}'),
    ('Mascara Majolica',                    'マジョリカ ラッシュ',               'Majolica Majorca', 'cosmetics',   'cây',  '{}'),
    ('Sữa rửa mặt Curel',                   'キュレル 泡洗顔料',                 'Curel',            'cosmetics',   'chai', '{liquid}'),
    ('Mặt nạ giấy cám gạo Keana (10 miếng)', '毛穴撫子 お米のマスク',            'Keana',            'cosmetics',   'hộp',  '{}'),
    ('Viên uống NMN JT Lab',                null,                                'JT Lab',           'supplements', 'hộp',  '{}'),
    ('Kem lót Decorte UV Comfort Tone Up CC', null,                              'Decorte',          'cosmetics',   'tuýp', '{liquid}')
  ) as v(name_vi, name_origin, brand, category, uom, restr)
  join public.brands b on b.name = v.brand
  join public.categories c on c.code = v.category
  returning id, name_vi
)
insert into public.product_variants (product_id, label, weight_g, ref_cost_jpy)
select p.id, v.label, v.weight_g, v.cost
from p
join (values
  ('Kem chống nắng Elixir Tone up hồng',  'Mặc định', 60,  1980),
  ('Mascara Majolica',                     'màu 999',  20,  1320),
  ('Sữa rửa mặt Curel',                    '150ml',    180, 1430),
  ('Sữa rửa mặt Curel',                    '300ml',    340, 2200),
  ('Mặt nạ giấy cám gạo Keana (10 miếng)', 'Mặc định', 150, 715),
  ('Viên uống NMN JT Lab',                 'Mặc định', 120, 8800),
  ('Kem lót Decorte UV Comfort Tone Up CC', '30mL',    70,  3300)
) as v(name_vi, label, weight_g, cost) on v.name_vi = p.name_vi;

insert into public.product_aliases (variant_id, alias)
select pv.id, a.alias
from public.product_variants pv
join public.products p on p.id = pv.product_id
join (values
  ('Kem chống nắng Elixir Tone up hồng', 'Mặc định', 'kcn elixir'),
  ('Kem chống nắng Elixir Tone up hồng', 'Mặc định', 'kcn elixir tone up hồng'),
  ('Mascara Majolica',                    'màu 999',  'majorlica'),
  ('Mascara Majolica',                    'màu 999',  'mascara majorlica'),
  ('Mặt nạ giấy cám gạo Keana (10 miếng)', 'Mặc định', 'mask cám gạo giấy'),
  ('Viên uống NMN JT Lab',                'Mặc định', 'nmn')
) as a(name_vi, label, alias) on a.name_vi = p.name_vi and a.label = pv.label;

insert into public.vendors (name, type, tax_free) values
  ('Matsumoto Kiyoshi', 'store', true),
  ('Don Quijote', 'store', true),
  ('Amazon Japan', 'online', false);

insert into public.carriers (name, rate_per_kg, rate_currency, weight_basis, min_fee, lead_time_days, note)
values ('Ký gửi mẫu (dữ liệu demo)', 250000, 'VND', 'actual', null, 7, 'Đơn giá minh hoạ, thay bằng số thật');

insert into public.customers (name, phone, group_code) values
  ('Khách mẫu A', '0900000001', 'retail'),
  ('Khách mẫu B', '0900000002', 'family');

-- -----------------------------------------------------------------------------
-- Một đơn mẫu trong một đợt mẫu: kiểm tra công thức theo ví dụ PLAN §3.8
-- (¥1.980 × 170 = 336.600; + 30.000 cước + 10.000 đóng gói; giá bán 455.000)
-- -----------------------------------------------------------------------------

with b as (
  insert into public.batches (name, carrier_id, weight_basis, rate_per_kg, status)
  select 'Đợt mẫu', c.id, 'actual', 250000, 'COLLECTING' from public.carriers c limit 1
  returning id
),
so as (
  insert into public.sales_orders (customer_id, channel, owner_id)
  select c.id, 'zalo', '00000000-0000-4000-8000-000000000003'
  from public.customers c where c.name = 'Khách mẫu A'
  returning id
),
items as (
  insert into public.order_items (sales_order_id, line_no, requested_text, variant_id, qty, status,
                                  price_status, unit_price_vnd, batch_id)
  select so.id, 1, '1 kcn elixir tone up hồng', pv.id, 1, 'PURCHASED', 'ACCEPTED', 455000, b.id
  from so, b, public.product_variants pv
  join public.products p on p.id = pv.product_id
  where p.name_vi = 'Kem chống nắng Elixir Tone up hồng'
  union all
  select so.id, 2, 'mascara majorlica màu 99', null, 1, 'WISHLIST', 'NOT_PRICED', null, b.id
  from so, b
  returning id, line_no
)
insert into public.order_item_costs (order_item_id, unit_cost_jpy, fx_rate_jpy_vnd, currency, purchase_date,
                                     est_unit_shipping_vnd, est_unit_packing_vnd, markup_pct,
                                     suggested_unit_price_vnd, unit_shipping_vnd, unit_packing_vnd)
select items.id, 1980, 170, 'JPY', current_date, 30000, 10000, 20, 455000, 30000, 10000
from items where items.line_no = 1;

update public.order_items
set needs_review = true, review_reason = 'Đơn ghi "màu 99", danh mục chỉ có "màu 999"'
where line_no = 2 and requested_text like 'mascara majorlica%';

-- -----------------------------------------------------------------------------
-- Giai đoạn 1: đơn vị vận chuyển mặc định để ước tính cước khi gợi ý giá
-- -----------------------------------------------------------------------------

update public.app_settings
set value = to_jsonb((select c.id::text from public.carriers c where c.name = 'Ký gửi mẫu (dữ liệu demo)'))
where key = 'default_carrier_id';

-- -----------------------------------------------------------------------------
-- Chứng từ mẫu ở trên giữ giá yên (currency = 'JPY'). Từ đây trở đi dùng VND như production:
-- e2e tạo phiếu mua mới bằng VND (hệ số 1).
-- -----------------------------------------------------------------------------
update public.app_settings set value = '"VND"' where key = 'purchase_currency';
