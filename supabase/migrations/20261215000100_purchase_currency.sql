-- =============================================================================
-- 20261215000100 · Tiền tệ nhập giá mua / giá vốn (purchase cost currency)
--
-- Quyết định chủ shop: cài đặt mới app_settings.purchase_currency = "VND" | "JPY" (mặc định "VND";
-- "JPY" giữ làm phương án dự phòng). Chỉ settings.write (Super Admin) đổi được: policy
-- app_settings_update (bản 20261212000100) chỉ mở khoá riêng fx_rate_jpy_vnd cho settings.fx và % lãi
-- cho settings.markup, khoá khác chỉ settings.write → không cần sửa policy, chỉ thêm ràng buộc giá trị.
--
-- QUY ƯỚC CHUNG CHO CẢ HAI CHẾ ĐỘ (không đổi tên cột để tránh xáo trộn):
--   * Mọi số tiền giá mua / giá vốn (purchase_items.unit_cost_jpy, order_item_costs.unit_cost_jpy,
--     product_variants.ref_cost_jpy, quotation_items.est_unit_cost_jpy, last_unit_cost_jpy của lịch sử
--     mua, tham số p_cost_jpy / unit_cost) là số tiền THEO TIỀN TỆ GIÁ VỐN của chứng từ.
--   * Chứng từ chốt HỆ SỐ QUY ĐỔI giá vốn vào cột fx_rate_jpy_vnd sẵn có:
--       JPY → tỷ giá hiện hành (như trước), VND → 1.
--   * Giá vốn VND = số tiền × hệ số, ở mọi nơi → view / công thức cũ (PLAN §5) vẫn đúng.
--   * Cước của đơn vị vận chuyển tính bằng JPY (carriers.rate_currency = 'JPY', cước đợt) luôn dùng
--     TỶ GIÁ THẬT (current_fx_rate() / tỷ giá chốt trên đợt), không bao giờ dùng hệ số giá vốn.
--
-- Hàm đổi sang hệ số giá vốn (trước dùng current_fx_rate() cho giá vốn):
--   create_purchase, quotation_price_hint.
-- Hàm sửa để mang theo / xoá tiền tệ: transfer_stock_item (sao currency), cancel_purchase (xoá currency).
-- create_purchase / save_quotation thêm tham số cuối p_currency text default null (chặn giá nhập theo
-- tiền tệ cũ khi chế độ vừa đổi); bản cũ bị drop để chỉ còn một hàm.
-- Ghi product_variants.ref_cost_jpy / ref_cost_currency cần finance.view_cost (trigger đóng dấu tiền tệ).
-- Guard: guard_purchase (so với cost_fx_rate() + cost_currency()), guard_order_item_cost (currency là
-- cột snapshot; giá trị phải khớp tiền tệ / hệ số hiện hành).
-- Rà soát không cần sửa: recalculate_batch (cước đợt, tỷ giá thật), suggested_unit_price (nhận hệ số
-- qua p_fx_rate), set_item_actual_costs / quote_order_items / respond_quote / convert_quotation /
-- reopen_item_price (không quy đổi giá vốn), view tài chính (dùng hệ số đã chốt trên dòng).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Cài đặt + ràng buộc giá trị
-- -----------------------------------------------------------------------------

insert into public.app_settings (key, value, description) values
  ('purchase_currency', '"VND"',
   'Tiền tệ nhập giá mua / giá vốn: "VND" hoặc "JPY". VND: hệ số quy đổi chốt trên phiếu = 1; '
   'JPY: chốt tỷ giá hiện hành. Chỉ Super Admin (settings.write) đổi.')
on conflict (key) do nothing;

-- Bản 20261212000100 + purchase_currency.
create or replace function public.validate_app_setting()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v numeric;
begin
  if new.key in ('fx_rate_jpy_vnd', 'default_markup_pct', 'price_rounding_vnd', 'default_packing_per_unit_vnd',
                 'default_deposit_pct', 'default_volumetric_divisor', 'quote_reminder_days', 'expiry_warning_days')
     -- % lãi theo nhóm khách: "" = chưa đặt (dùng % sản phẩm / mặc định), còn lại phải là số
     or (new.key in ('markup_pct_retail', 'markup_pct_wholesale', 'markup_pct_family') and new.value <> '""'::jsonb) then
    if jsonb_typeof(new.value) <> 'number' then
      raise exception 'Cài đặt "%" phải là số', new.key;
    end if;
    v := (new.value #>> '{}')::numeric;
    if (new.key = 'fx_rate_jpy_vnd' and (v < 1 or v > 1000 or v <> round(v, 4)))
       or (new.key in ('default_markup_pct', 'markup_pct_retail', 'markup_pct_wholesale', 'markup_pct_family')
           and (v < 0 or v > 500))
       or (new.key = 'price_rounding_vnd' and (v < 1 or v <> trunc(v)))
       or (new.key = 'default_packing_per_unit_vnd' and (v < 0 or v <> trunc(v)))
       or (new.key = 'default_deposit_pct' and (v < 0 or v > 100))
       or (new.key = 'default_volumetric_divisor' and (v <= 0 or v <> trunc(v)))
       or (new.key in ('quote_reminder_days', 'expiry_warning_days') and (v < 0 or v <> trunc(v))) then
      raise exception 'Giá trị % không hợp lệ cho cài đặt "%"', new.value, new.key;
    end if;
  elsif new.key in ('default_weight_basis') and new.value #>> '{}' not in ('actual', 'volumetric', 'max') then
    raise exception 'default_weight_basis phải là actual / volumetric / max';
  elsif new.key in ('default_allocation_method') and new.value #>> '{}' not in ('by_weight', 'by_qty', 'manual') then
    raise exception 'default_allocation_method phải là by_weight / by_qty / manual';
  elsif new.key = 'purchase_currency'
        and (jsonb_typeof(new.value) <> 'string' or new.value #>> '{}' not in ('VND', 'JPY')) then
    raise exception 'purchase_currency phải là "VND" hoặc "JPY"';
  end if;
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- 2. Tiền tệ giá vốn hiện hành và hệ số quy đổi
-- -----------------------------------------------------------------------------

create or replace function public.cost_currency()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case when public.setting_text('purchase_currency') = 'JPY' then 'JPY' else 'VND' end;
$$;

comment on function public.cost_currency() is
  'Tiền tệ nhập giá mua / giá vốn hiện hành (app_settings.purchase_currency): ''VND'' | ''JPY''. '
  'Thiếu / sai giá trị → ''VND''.';

create or replace function public.cost_fx_rate()
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select case when public.cost_currency() = 'JPY' then public.current_fx_rate() else 1::numeric end;
$$;

comment on function public.cost_fx_rate() is
  'Hệ số quy đổi giá vốn sang VND chốt vào fx_rate_jpy_vnd của chứng từ mới: 1 khi VND, tỷ giá hiện hành '
  'khi JPY. KHÔNG dùng cho cước tính bằng JPY (dùng current_fx_rate()).';

revoke execute on function public.cost_currency() from public, anon;
revoke execute on function public.cost_fx_rate() from public, anon;
grant execute on function public.cost_currency() to authenticated, service_role;
grant execute on function public.cost_fx_rate() to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 3. Cột tiền tệ trên chứng từ
-- -----------------------------------------------------------------------------

-- Phiếu mua: phiếu cũ đều là JPY.
alter table public.purchases
  add column currency text not null default 'JPY' check (currency in ('JPY', 'VND'));
-- Mặc định tiền tệ + hệ số theo chế độ hiện hành (chèn thẳng không ghi hai cột này vẫn khớp guard).
alter table public.purchases alter column currency set default public.cost_currency();
alter table public.purchases alter column fx_rate_jpy_vnd set default public.cost_fx_rate();

comment on column public.purchases.currency is
  'Tiền tệ giá mua của phiếu (JPY / VND), chốt từ cost_currency() lúc tạo.';
comment on column public.purchases.fx_rate_jpy_vnd is
  'Hệ số quy đổi giá vốn sang VND chốt lúc tạo phiếu: tỷ giá JPY→VND khi currency = JPY, 1 khi VND.';

-- Giá vốn dòng đơn: NULL = chưa có giá vốn.
alter table public.order_item_costs
  add column currency text check (currency in ('JPY', 'VND'));
update public.order_item_costs set currency = 'JPY' where unit_cost_jpy is not null;

comment on column public.order_item_costs.currency is
  'Tiền tệ của unit_cost_jpy (JPY / VND), chốt từ phiếu mua. NULL = chưa có giá vốn.';
comment on column public.order_item_costs.unit_cost_jpy is
  'Giá mua / đv theo tiền tệ ở cột currency (tên cột giữ từ khi chỉ có JPY). Giá vốn VND = × fx_rate_jpy_vnd.';
comment on column public.order_item_costs.fx_rate_jpy_vnd is
  'Hệ số quy đổi giá vốn sang VND chốt từ phiếu mua: tỷ giá khi currency = JPY, 1 khi VND.';

comment on column public.purchase_items.unit_cost_jpy is
  'Giá mua / đv theo tiền tệ của phiếu (purchases.currency); tên cột giữ từ khi chỉ có JPY.';

-- Giá vốn tham khảo của biến thể.
alter table public.product_variants
  add column ref_cost_currency text check (ref_cost_currency in ('JPY', 'VND'));
update public.product_variants set ref_cost_currency = 'JPY' where ref_cost_jpy is not null;

comment on column public.product_variants.ref_cost_currency is
  'Tiền tệ của ref_cost_jpy (JPY / VND). Tự đặt theo cost_currency() khi ref_cost_jpy đổi mà không ghi kèm tiền tệ. '
  'Ghi ref_cost_jpy / ref_cost_currency cần finance.view_cost.';
comment on column public.product_variants.ref_cost_jpy is
  'Giá vốn tham khảo theo tiền tệ ở ref_cost_currency (tên cột giữ từ khi chỉ có JPY). Ghi cần finance.view_cost.';

-- Ghi giá vốn tham khảo (insert có giá trị / update đổi số tiền hoặc tiền tệ) cần finance.view_cost:
-- giá vốn là dữ liệu bí mật, product.write không đủ. auth.uid() NULL (hệ thống / service) bỏ qua.
-- Không dựa vào _trusted_write(): create_purchase (security invoker) ghi giá vốn tham khảo bằng quyền
-- người gọi, và người mua hàng đã cần finance.view_cost để ghi order_item_costs.
-- Tiền tệ: chỉ đóng dấu chế độ HIỆN HÀNH khi số tiền thật sự đổi mà không ghi kèm tiền tệ;
-- số tiền không đổi thì giữ tiền tệ cũ (không gắn lại chế độ mới cho số đã nhập theo chế độ cũ).
create or replace function public.stamp_variant_ref_cost_currency()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select auth.uid()) is not null
     and ((tg_op = 'INSERT' and (new.ref_cost_jpy is not null or new.ref_cost_currency is not null))
          or (tg_op = 'UPDATE' and (new.ref_cost_jpy is distinct from old.ref_cost_jpy
                                    or new.ref_cost_currency is distinct from old.ref_cost_currency)))
     and not public.has_permission('finance.view_cost') then
    raise exception using errcode = '42501',
      message = 'Cần quyền xem giá vốn (finance.view_cost) để ghi giá vốn tham khảo';
  end if;

  if new.ref_cost_jpy is null then
    new.ref_cost_currency := null;
  elsif tg_op = 'INSERT' then
    new.ref_cost_currency := coalesce(new.ref_cost_currency, public.cost_currency());
  elsif new.ref_cost_jpy is distinct from old.ref_cost_jpy then
    -- Số tiền đổi: tiền tệ ghi kèm (nếu có đổi) hoặc chế độ hiện hành.
    if new.ref_cost_currency is null or new.ref_cost_currency is not distinct from old.ref_cost_currency then
      new.ref_cost_currency := public.cost_currency();
    end if;
  elsif new.ref_cost_currency is null then
    -- Số tiền không đổi mà tiền tệ bị xoá: giữ tiền tệ cũ (số cũ trước khi có cột là JPY).
    new.ref_cost_currency := coalesce(old.ref_cost_currency, 'JPY');
  end if;
  return new;
end;
$$;
revoke execute on function public.stamp_variant_ref_cost_currency() from public, anon, authenticated;

create trigger b_stamp_ref_cost_currency
  before insert or update on public.product_variants
  for each row execute function public.stamp_variant_ref_cost_currency();

-- Giá vốn dự kiến của báo giá: mục cũ là JPY; mục mới theo chế độ lúc lưu (save_quotation không ghi cột này).
alter table public.quotation_items
  add column cost_currency text not null default 'JPY' check (cost_currency in ('JPY', 'VND'));
alter table public.quotation_items alter column cost_currency set default public.cost_currency();

comment on column public.quotation_items.cost_currency is
  'Tiền tệ của est_unit_cost_jpy (JPY / VND), theo cost_currency() lúc lưu báo giá.';
comment on column public.quotation_items.est_unit_cost_jpy is
  'Giá vốn dự kiến lúc báo giá (chưa mua), theo tiền tệ ở cost_currency.';

-- Quyền đọc cột (tiền tệ không bí mật): bảng khoá theo cột phải cấp riêng cột mới.
-- purchases có SELECT cả bảng (20261213000200) nên đã gồm cột mới.
grant select (currency) on public.order_item_costs to authenticated;
grant select (ref_cost_currency) on public.product_variants to authenticated;
grant select (cost_currency) on public.quotation_items to authenticated;

-- -----------------------------------------------------------------------------
-- 4. Guard phiếu mua — bản 20261208000450, so với hệ số / tiền tệ giá vốn hiện hành
-- -----------------------------------------------------------------------------

create or replace function public.guard_purchase()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null or public.has_permission('settings.write') then
    return new;
  end if;
  if tg_op = 'INSERT'
     and (new.currency is distinct from public.cost_currency()
          or new.fx_rate_jpy_vnd is distinct from public.cost_fx_rate()) then
    raise exception 'Phiếu mua phải dùng tiền tệ giá vốn % với hệ số quy đổi %',
      public.cost_currency(), public.cost_fx_rate();
  end if;
  if tg_op = 'UPDATE'
     and (new.fx_rate_jpy_vnd is distinct from old.fx_rate_jpy_vnd or new.currency is distinct from old.currency) then
    raise exception 'Không sửa được tiền tệ / tỷ giá đã chốt trên phiếu mua';
  end if;
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- 5. Guard chi phí dòng đơn — bản 20261211000200 + currency là cột snapshot giá vốn,
--    giá trị mới phải khớp tiền tệ / hệ số hiện hành (trừ settings.write).
-- -----------------------------------------------------------------------------

create or replace function public.guard_order_item_cost()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_is_insert boolean := tg_op = 'INSERT';
  v_closed    boolean;
begin
  if (select auth.uid()) is null then
    return new;
  end if;

  -- Chuyển hàng tồn: transfer_stock_item sao giá vốn sang dòng mới (giữ nguyên giá vốn).
  if public._stock_transfer_write() then
    return new;
  end if;

  if not v_is_insert and new.order_item_id is distinct from old.order_item_id then
    raise exception 'Không đổi được dòng đơn của bản ghi chi phí';
  end if;

  -- Dòng đã chuyển sang khách khác: chi phí đã đi theo dòng mới, khoá bản ghi cũ.
  if exists (select 1 from public.order_items oi
             where oi.id = new.order_item_id and oi.status = 'TRANSFERRED') then
    raise exception 'Dòng đã chuyển sang đơn khách khác, không sửa được chi phí';
  end if;

  v_closed := exists (
    select 1 from public.order_items oi
    join public.batches b on b.id = oi.batch_id
    where oi.id = new.order_item_id and b.status = 'CLOSED');

  -- Snapshot giá vốn: chỉ create_purchase / cancel_purchase (cờ ghi tin cậy) ghi được
  if (v_is_insert and (new.unit_cost_jpy is not null or new.fx_rate_jpy_vnd is not null
                       or new.purchase_date is not null or new.vendor_id is not null
                       or new.currency is not null))
     or (not v_is_insert and (new.unit_cost_jpy is distinct from old.unit_cost_jpy
                              or new.fx_rate_jpy_vnd is distinct from old.fx_rate_jpy_vnd
                              or new.purchase_date is distinct from old.purchase_date
                              or new.vendor_id is distinct from old.vendor_id
                              or new.currency is distinct from old.currency)) then
    if not public._trusted_write() then
      raise exception using errcode = '42501',
        message = 'Giá vốn, tỷ giá, ngày mua, người bán chỉ ghi qua phiếu mua (tạo / huỷ phiếu mua)';
    end if;
    perform public.require_permission('purchase.write');
    if v_closed then
      raise exception 'Đợt đã đóng sổ: không sửa được giá vốn của dòng';
    end if;
    if new.unit_cost_jpy is not null
       and not public.has_permission('settings.write')
       and (new.currency is distinct from public.cost_currency()
            or new.fx_rate_jpy_vnd is distinct from public.cost_fx_rate()) then
      raise exception 'Giá vốn phải theo tiền tệ giá vốn hiện hành (%) với hệ số quy đổi %',
        public.cost_currency(), public.cost_fx_rate();
    end if;
  end if;

  -- Ước tính để gợi ý giá
  if (v_is_insert and (new.est_unit_shipping_vnd is not null or new.est_unit_packing_vnd is not null
                       or new.markup_pct is not null or new.suggested_unit_price_vnd is not null))
     or (not v_is_insert and (new.est_unit_shipping_vnd is distinct from old.est_unit_shipping_vnd
                              or new.est_unit_packing_vnd is distinct from old.est_unit_packing_vnd
                              or new.markup_pct is distinct from old.markup_pct
                              or new.suggested_unit_price_vnd is distinct from old.suggested_unit_price_vnd)) then
    perform public.require_any_permission(array['quote.write', 'purchase.write']);
    if v_closed then
      raise exception 'Đợt đã đóng sổ: không sửa được chi phí ước tính của dòng';
    end if;
  end if;

  -- Chi phí thực tế phân bổ từ đợt
  if (v_is_insert and (new.unit_shipping_vnd is not null or new.unit_packing_vnd is not null
                       or new.unit_other_vnd is not null or new.shipping_override))
     or (not v_is_insert and (new.unit_shipping_vnd is distinct from old.unit_shipping_vnd
                              or new.unit_packing_vnd is distinct from old.unit_packing_vnd
                              or new.unit_other_vnd is distinct from old.unit_other_vnd
                              or new.shipping_override is distinct from old.shipping_override)) then
    perform public.require_permission('batch.write');
    if v_closed then
      raise exception 'Đợt đã đóng sổ: không sửa được chi phí thực tế của dòng';
    end if;
  end if;

  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- 6. create_purchase — bản 20261212000100, giá vốn theo tiền tệ / hệ số giá vốn
--    Dòng JSON: unit_cost (mới) hoặc unit_cost_jpy (cũ), theo tiền tệ giá vốn hiện hành.
--    Cước ước tính từ đơn vị vận chuyển tính bằng JPY dùng tỷ giá thật.
--    p_currency (tuỳ chọn): tiền tệ màn hình nhập giá đang dùng; khác cost_currency() (Super Admin vừa
--    đổi chế độ) thì từ chối để giá không bị hiểu sai tiền tệ. Thêm tham số đổi chữ ký → drop bản cũ.
-- -----------------------------------------------------------------------------

drop function public.create_purchase(uuid, date, text, jsonb);

create function public.create_purchase(
  p_vendor_id     uuid,
  p_purchase_date date,
  p_note          text,
  p_items         jsonb,
  p_currency      text default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id        uuid := gen_random_uuid();
  v_cur       text := public.cost_currency();
  v_factor    numeric := public.cost_fx_rate();
  v_fx        numeric := public.current_fx_rate();
  v_date      date := coalesce(p_purchase_date, current_date);
  v_rate      numeric;
  v_rate_cur  text;
  v_pack      numeric := coalesce(public.setting_numeric('default_packing_per_unit_vnd'), 10000);
  v_round     numeric := coalesce(public.setting_numeric('price_rounding_vnd'), 5000);
  v_def_mk    numeric := coalesce(public.setting_numeric('default_markup_pct'), 20);
  v_item      jsonb;
  v_idx       bigint;
  v_ids       uuid[] := '{}'::uuid[];
  v_oi_id     uuid;
  v_cost      numeric;
  v_qty       numeric;
  v_status    text;
  v_item_qty  numeric;
  v_variant   uuid;
  v_weight    int;
  v_markup    numeric;
  v_ship      numeric;
  v_suggested numeric;
  v_n         int;
begin
  perform public.require_permission('purchase.write');
  if p_currency is not null and p_currency is distinct from v_cur then
    raise exception 'Tiền tệ giá mua vừa được đổi; hãy tải lại trang và nhập lại giá';
  end if;
  if p_vendor_id is not null and not exists (select 1 from public.vendors v where v.id = p_vendor_id) then
    raise exception 'Không tìm thấy người bán';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Phiếu mua phải có ít nhất một dòng';
  end if;

  insert into public.purchases (id, vendor_id, purchase_date, fx_rate_jpy_vnd, currency, note)
  values (v_id, p_vendor_id, v_date, v_factor, v_cur, nullif(btrim(p_note), ''));

  select c.rate_per_kg, c.rate_currency into v_rate, v_rate_cur
  from public.carriers c
  where c.id = nullif(public.setting_text('default_carrier_id'), '')::uuid;

  for v_item, v_idx in
    select t.e, t.i from jsonb_array_elements(p_items) with ordinality as t(e, i)
  loop
    v_oi_id := nullif(btrim(v_item ->> 'order_item_id'), '')::uuid;
    if v_oi_id is null then
      raise exception 'Dòng %: thiếu dòng đơn hàng', v_idx;
    end if;
    if v_oi_id = any (v_ids) then
      raise exception 'Dòng %: dòng đơn hàng bị lặp', v_idx;
    end if;
    v_ids := v_ids || v_oi_id;

    v_cost := coalesce(nullif(btrim(v_item ->> 'unit_cost'), ''),
                       nullif(btrim(v_item ->> 'unit_cost_jpy'), ''))::numeric;
    if v_cost is null or v_cost < 0 or v_cost <> trunc(v_cost) or v_cost >= 1000000000000 then
      raise exception 'Dòng %: đơn giá mua phải là số nguyên ≥ 0', v_idx;
    end if;

    -- I7: khoá dòng rồi mới kiểm tra trạng thái (hai phiếu mua đồng thời không mua trùng)
    perform 1 from public.order_items oi where oi.id = v_oi_id for update;
    select oi.status, oi.qty, oi.variant_id, pv.weight_g,
           coalesce(cu.markup_pct, public.customer_group_markup(cu.group_code), p.markup_pct, v_def_mk)
    into v_status, v_item_qty, v_variant, v_weight, v_markup
    from public.order_items oi
    join public.sales_orders so on so.id = oi.sales_order_id
    left join public.customers cu on cu.id = so.customer_id
    left join public.product_variants pv on pv.id = oi.variant_id
    left join public.products p on p.id = pv.product_id
    where oi.id = v_oi_id;
    if not found then
      raise exception 'Dòng %: không tìm thấy dòng đơn hàng', v_idx;
    end if;
    if v_status <> 'CONFIRMED' then
      raise exception 'Dòng %: chỉ mua được dòng Đã chốt (dòng đang ở trạng thái %)', v_idx, v_status;
    end if;

    v_qty := coalesce(nullif(btrim(v_item ->> 'qty'), '')::numeric, v_item_qty);
    if v_qty <> v_item_qty then
      raise exception 'Dòng %: số lượng mua (%) khác số lượng đặt (%); hãy sửa số lượng dòng đơn trước', v_idx, v_qty, v_item_qty;
    end if;

    -- Cước ước tính: đơn giá cước JPY quy đổi bằng tỷ giá thật (không phải hệ số giá vốn).
    v_ship := case
      when v_weight is not null and v_rate is not null
      then round(v_weight / 1000.0 * v_rate * case when v_rate_cur = 'JPY' then v_fx else 1 end)
    end;

    v_suggested := public.suggested_unit_price(v_cost, v_factor, v_ship, v_pack, v_markup, v_round);

    perform pg_catalog.set_config('app.trusted_write', 'on', true);
    insert into public.purchase_items (purchase_id, order_item_id, variant_id, qty, unit_cost_jpy)
    values (v_id, v_oi_id, v_variant, v_qty, v_cost);

    insert into public.order_item_costs as c (
      order_item_id, unit_cost_jpy, fx_rate_jpy_vnd, currency, purchase_date, vendor_id,
      est_unit_shipping_vnd, est_unit_packing_vnd, markup_pct, suggested_unit_price_vnd)
    values (
      v_oi_id, v_cost, v_factor, v_cur, v_date, p_vendor_id,
      v_ship, v_pack, v_markup, v_suggested)
    on conflict (order_item_id) do update set
      unit_cost_jpy            = excluded.unit_cost_jpy,
      fx_rate_jpy_vnd          = excluded.fx_rate_jpy_vnd,
      currency                 = v_cur,
      purchase_date            = excluded.purchase_date,
      vendor_id                = excluded.vendor_id,
      est_unit_shipping_vnd    = excluded.est_unit_shipping_vnd,
      est_unit_packing_vnd     = excluded.est_unit_packing_vnd,
      markup_pct               = excluded.markup_pct,
      suggested_unit_price_vnd = v_suggested;
    perform pg_catalog.set_config('app.trusted_write', 'off', true);

    update public.order_items set status = 'PURCHASED' where id = v_oi_id and status = 'CONFIRMED';
    get diagnostics v_n = row_count;
    if v_n <> 1 then
      raise exception using errcode = '42501', message = 'Bạn không có quyền chuyển dòng sang Đã mua';
    end if;

    if v_variant is not null then
      update public.product_variants set ref_cost_jpy = v_cost, ref_cost_currency = v_cur where id = v_variant;
    end if;
  end loop;

  return v_id;
end;
$$;

revoke execute on function public.create_purchase(uuid, date, text, jsonb, text) from public, anon;
grant execute on function public.create_purchase(uuid, date, text, jsonb, text) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 7. Huỷ phiếu mua — bản 20261211000200, xoá cả tiền tệ của snapshot giá vốn
-- -----------------------------------------------------------------------------

create or replace function public.cancel_purchase(p_purchase_id uuid, p_reason text)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_status text;
  v_po     text;
  v_lines  text;
  r        record;
begin
  perform public.require_permission('purchase.write');
  if nullif(btrim(p_reason), '') is null then
    raise exception 'Huỷ phiếu mua phải ghi lý do';
  end if;
  select p.status, p.po_number into v_status, v_po
  from public.purchases p where p.id = p_purchase_id
  for update;
  if not found then
    raise exception 'Không tìm thấy phiếu mua';
  end if;
  if v_status = 'CANCELLED' then
    raise exception 'Phiếu mua % đã huỷ', v_po;
  end if;

  -- Khoá các dòng đơn của phiếu (theo id) TRƯỚC khi kiểm tra: transfer_stock_item khoá dòng nguồn
  -- FOR UPDATE nên hai thao tác không chen nhau (kiểm tra luôn thấy trạng thái đã chuyển mới nhất).
  perform 1 from public.order_items oi
  where oi.id in (select pi.order_item_id from public.purchase_items pi where pi.purchase_id = p_purchase_id)
  order by oi.id
  for update;

  select string_agg(so.so_number || ' dòng ' || oi.line_no || ' (' || oi.status || ')', ', '
                    order by so.so_number, oi.line_no)
  into v_lines
  from public.purchase_items pi
  join public.order_items oi on oi.id = pi.order_item_id
  join public.sales_orders so on so.id = oi.sales_order_id
  where pi.purchase_id = p_purchase_id
    and oi.status in ('PACKED', 'SHIPPED', 'ARRIVED_VN', 'DELIVERED', 'COMPLETED', 'RETURNED');
  if v_lines is not null then
    raise exception 'Phiếu mua % có dòng đã đóng gói / gửi đi, không huỷ được: %', v_po, v_lines;
  end if;

  select string_agg(so.so_number || ' dòng ' || oi.line_no, ', ' order by so.so_number, oi.line_no)
  into v_lines
  from public.purchase_items pi
  join public.order_items oi on oi.id = pi.order_item_id
  join public.sales_orders so on so.id = oi.sales_order_id
  where pi.purchase_id = p_purchase_id
    and (oi.status = 'TRANSFERRED'
         or exists (select 1 from public.order_item_history h
                    where h.order_item_id = oi.id and h.field = 'transferred_to'));
  if v_lines is not null then
    raise exception 'Phiếu mua % có hàng tồn đã chuyển sang khách khác, không huỷ được: %', v_po, v_lines;
  end if;

  perform pg_catalog.set_config('app.trusted_write', 'on', true);
  update public.purchases
  set status = 'CANCELLED',
      note = concat_ws(E'\n', nullif(note, ''), 'Huỷ: ' || btrim(p_reason))
  where id = p_purchase_id;
  perform pg_catalog.set_config('app.trusted_write', 'off', true);

  perform pg_catalog.set_config('app.status_note', 'Huỷ phiếu mua ' || v_po || ': ' || btrim(p_reason), true);
  for r in
    select oi.id, oi.price_status
    from public.purchase_items pi
    join public.order_items oi on oi.id = pi.order_item_id
    where pi.purchase_id = p_purchase_id
      and oi.status = 'PURCHASED'
      and not exists (
        select 1 from public.purchase_items pi2
        join public.purchases p2 on p2.id = pi2.purchase_id
        where pi2.order_item_id = oi.id and p2.status = 'OPEN')
    for update of oi
  loop
    update public.order_items set status = 'CONFIRMED' where id = r.id;
    if r.price_status = 'NOT_PRICED' then
      perform pg_catalog.set_config('app.trusted_write', 'on', true);
      update public.order_item_costs
      set unit_cost_jpy = null, fx_rate_jpy_vnd = null, currency = null, purchase_date = null, vendor_id = null,
          est_unit_shipping_vnd = null, est_unit_packing_vnd = null, markup_pct = null,
          suggested_unit_price_vnd = null
      where order_item_id = r.id;
      perform pg_catalog.set_config('app.trusted_write', 'off', true);
    end if;
  end loop;
  perform pg_catalog.set_config('app.status_note', '', true);
end;
$$;

-- -----------------------------------------------------------------------------
-- 8. Chuyển hàng tồn — bản 20261212000100, sao cả tiền tệ giá vốn (giá gợi ý dùng hệ số đã chốt)
-- -----------------------------------------------------------------------------

create or replace function public.transfer_stock_item(
  p_item_id               uuid,
  p_qty                   numeric,
  p_target_order_id       uuid default null,
  p_new_order_customer_id uuid default null,
  p_note                  text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid       uuid := (select auth.uid());
  v_note      text := nullif(btrim(p_note), '');
  s           public.order_items%rowtype;
  sc          public.order_item_costs%rowtype;
  v_has_cost  boolean;
  v_src_so    text;
  v_src_cust  uuid;
  v_src_order uuid;
  v_lock      uuid;
  v_tgt_active boolean;
  v_target    uuid;
  v_tgt_so    text;
  v_tgt_cust  uuid;
  v_tgt_stat  text;
  v_full      boolean;
  v_t_id      uuid;
  v_t_line    int;
  v_n_id      uuid := gen_random_uuid();
  v_n_line    int;
  v_markup    numeric;
  v_def_mk    numeric := coalesce(public.setting_numeric('default_markup_pct'), 20);
  v_round     numeric := coalesce(public.setting_numeric('price_rounding_vnd'), 5000);
  v_qty_txt   text;
  v_out_note  text;
  v_in_note   text;
begin
  if v_uid is not null then
    perform public.require_permission('order.update');
  end if;
  if (p_target_order_id is null) = (p_new_order_customer_id is null) then
    raise exception 'Chọn đúng một nơi nhận: đơn có sẵn hoặc khách cho đơn mới';
  end if;
  if p_new_order_customer_id is not null and v_uid is not null then
    perform public.require_permission('order.create');
  end if;
  if p_item_id is null then
    raise exception 'Thiếu dòng hàng tồn';
  end if;
  if p_qty is null or p_qty <= 0 then
    raise exception 'Số lượng chuyển phải lớn hơn 0';
  end if;
  if p_qty <> round(p_qty, 2) or p_qty >= 100000000 then
    raise exception 'Số lượng chuyển không hợp lệ (tối đa 2 chữ số thập phân)';
  end if;

  -- Thứ tự khoá cố định (tránh deadlock), khớp _insert_order_items / _refresh_order_status:
  --   1. advisory lock 'sales_order:<id>' của đơn nguồn + đơn nhận, theo id tăng dần
  --   2. hàng sales_orders FOR NO KEY UPDATE (không chặn KEY SHARE của FK khi nơi khác thêm dòng /
  --      phân bổ thanh toán), theo id tăng dần
  --   3. dòng nguồn FOR UPDATE, rồi mới kiểm tra (hai thao tác đồng thời không chuyển trùng)
  select oi.sales_order_id into v_src_order from public.order_items oi where oi.id = p_item_id;
  if not found then
    raise exception 'Không tìm thấy dòng đơn hàng';
  end if;
  if p_target_order_id is not null and p_target_order_id = v_src_order then
    raise exception 'Đơn nhận trùng đơn nguồn; chỉ chuyển sang đơn của khách khác';
  end if;
  for v_lock in
    select x from unnest(array_remove(array[v_src_order, p_target_order_id], null)) x order by x
  loop
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('sales_order:' || v_lock::text));
  end loop;
  perform 1 from public.sales_orders so
  where so.id in (v_src_order, p_target_order_id)
  order by so.id
  for no key update;

  select * into s from public.order_items oi where oi.id = p_item_id for update;
  if not found or s.sales_order_id <> v_src_order then
    raise exception 'Dòng đơn hàng vừa bị thay đổi, hãy thử lại';
  end if;
  select so.so_number, so.customer_id into v_src_so, v_src_cust
  from public.sales_orders so where so.id = s.sales_order_id;
  if s.price_status <> 'REJECTED' or s.status not in ('PURCHASED', 'PACKED', 'SHIPPED', 'ARRIVED_VN') then
    raise exception '% dòng % không phải hàng tồn (cần khách từ chối, đã mua và chưa giao; đang ở %, giá %)',
      v_src_so, s.line_no, s.status, s.price_status;
  end if;
  if p_qty > s.qty then
    raise exception 'Số lượng chuyển (%) vượt số lượng tồn (%)', pg_catalog.trim_scale(p_qty), pg_catalog.trim_scale(s.qty);
  end if;
  if s.batch_id is not null
     and exists (select 1 from public.batches b where b.id = s.batch_id and b.status = 'CLOSED') then
    raise exception '% dòng % thuộc đợt đã đóng sổ, không chuyển được', v_src_so, s.line_no;
  end if;

  -- Đích (đơn có sẵn đã khoá ở bước 2)
  if p_target_order_id is not null then
    select so.so_number, so.customer_id, so.status, cu.is_active
    into v_tgt_so, v_tgt_cust, v_tgt_stat, v_tgt_active
    from public.sales_orders so
    join public.customers cu on cu.id = so.customer_id
    where so.id = p_target_order_id;
    if not found then
      raise exception 'Không tìm thấy đơn nhận';
    end if;
    if v_tgt_stat <> 'OPEN' then
      raise exception 'Đơn % đã hoàn tất / đã huỷ, không nhận hàng được', v_tgt_so;
    end if;
    if v_tgt_cust = v_src_cust then
      raise exception 'Đơn % cùng khách với đơn nguồn; chỉ chuyển sang khách khác', v_tgt_so;
    end if;
    if not v_tgt_active then
      raise exception 'Khách của đơn % đã ngưng hoạt động, không nhận hàng được', v_tgt_so;
    end if;
    v_target := p_target_order_id;
  else
    if p_new_order_customer_id = v_src_cust then
      raise exception 'Khách nhận trùng khách của đơn nguồn; chỉ chuyển sang khách khác';
    end if;
    if not exists (select 1 from public.customers c where c.id = p_new_order_customer_id and c.is_active) then
      raise exception 'Không tìm thấy khách hàng đang hoạt động';
    end if;
    -- Đơn mới sinh trong giao dịch này: chưa ai thấy nên không cần khoá.
    v_target := gen_random_uuid();
    v_tgt_cust := p_new_order_customer_id;
    -- Như create_sales_order: số đơn do trigger sinh (next_document_number), kênh và % cọc mặc định.
    insert into public.sales_orders (id, customer_id, order_date, deposit_pct, note)
    values (
      v_target, p_new_order_customer_id,
      (pg_catalog.now() at time zone 'UTC' + interval '7 hours')::date,  -- ngày hiện tại giờ VN (UTC+7)
      coalesce(public.setting_numeric('default_deposit_pct'), 0),
      'Chuyển hàng tồn từ ' || v_src_so);
    select so.so_number into v_tgt_so from public.sales_orders so where so.id = v_target;
  end if;

  v_full := p_qty = s.qty;
  if v_full then
    v_t_id := s.id;
    v_t_line := s.line_no;
  else
    v_t_id := gen_random_uuid();
    select coalesce(max(oi.line_no), 0) + 1 into v_t_line
    from public.order_items oi where oi.sales_order_id = s.sales_order_id;
  end if;
  select coalesce(max(oi.line_no), 0) + 1 into v_n_line
  from public.order_items oi where oi.sales_order_id = v_target;

  v_qty_txt := pg_catalog.trim_scale(p_qty)::text;
  v_out_note := concat_ws(' · ',
    'Chuyển ' || v_qty_txt || ' sang ' || v_tgt_so || ' dòng ' || v_n_line, v_note);
  v_in_note := concat_ws(' · ',
    'Chuyển ' || v_qty_txt || ' từ ' || v_src_so || ' dòng ' || v_t_line, v_note);

  select * into sc from public.order_item_costs c where c.order_item_id = s.id;
  v_has_cost := found;

  perform pg_catalog.set_config('app.stock_transfer', 'on', true);

  -- Dòng nguồn / dòng T
  if v_full then
    perform pg_catalog.set_config('app.status_note', v_out_note, true);
    update public.order_items set status = 'TRANSFERRED' where id = s.id;
    perform pg_catalog.set_config('app.status_note', '', true);
  else
    update public.order_items set qty = s.qty - p_qty where id = s.id;

    insert into public.order_items (
      id, sales_order_id, line_no, requested_text, variant_id, qty, status, price_status,
      unit_price_vnd, quoted_at, quoted_by, accepted_at, accepted_by, accept_note,
      batch_id, needs_review, review_reason, note)
    values (
      v_t_id, s.sales_order_id, v_t_line, s.requested_text, s.variant_id, p_qty, 'TRANSFERRED', 'REJECTED',
      s.unit_price_vnd, s.quoted_at, s.quoted_by, s.accepted_at, s.accepted_by, s.accept_note,
      s.batch_id, false, null, 'Tách từ dòng ' || s.line_no || ' để chuyển sang ' || v_tgt_so);

    if v_has_cost then
      insert into public.order_item_costs (
        order_item_id, unit_cost_jpy, fx_rate_jpy_vnd, currency, purchase_date, vendor_id,
        est_unit_shipping_vnd, est_unit_packing_vnd, markup_pct, suggested_unit_price_vnd,
        unit_shipping_vnd, unit_packing_vnd, unit_other_vnd, shipping_override)
      values (
        v_t_id, sc.unit_cost_jpy, sc.fx_rate_jpy_vnd, sc.currency, sc.purchase_date, sc.vendor_id,
        sc.est_unit_shipping_vnd, sc.est_unit_packing_vnd, sc.markup_pct, sc.suggested_unit_price_vnd,
        sc.unit_shipping_vnd, sc.unit_packing_vnd, sc.unit_other_vnd, sc.shipping_override);
    end if;

    insert into public.order_item_history (order_item_id, field, old_value, new_value, changed_by, note)
    values (s.id, 'transferred_to', v_t_id::text, v_n_id::text, v_uid,
            concat_ws(' · ', 'Tách ' || v_qty_txt || ' sang dòng ' || v_t_line,
                      'Chuyển sang ' || v_tgt_so || ' dòng ' || v_n_line, v_note));
  end if;

  insert into public.order_item_history (order_item_id, field, old_value, new_value, changed_by, note)
  values (v_t_id, 'transferred_to', v_qty_txt, v_n_id::text, v_uid, v_out_note);

  -- Dòng N ở đơn đích
  insert into public.order_items (
    id, sales_order_id, line_no, requested_text, variant_id, qty, status, price_status,
    unit_price_vnd, batch_id, needs_review, transferred_from_item_id, note)
  values (
    v_n_id, v_target, v_n_line, s.requested_text, s.variant_id, p_qty, s.status, 'NOT_PRICED',
    null, s.batch_id, false, v_t_id, v_note);

  if v_has_cost then
    select coalesce(cu.markup_pct, public.customer_group_markup(cu.group_code), p.markup_pct, v_def_mk) into v_markup
    from public.customers cu
    left join public.product_variants pv on pv.id = s.variant_id
    left join public.products p on p.id = pv.product_id
    where cu.id = v_tgt_cust;

    -- Giá gợi ý dùng hệ số đã chốt trên dòng nguồn (không theo chế độ / tỷ giá hiện hành).
    insert into public.order_item_costs (
      order_item_id, unit_cost_jpy, fx_rate_jpy_vnd, currency, purchase_date, vendor_id,
      est_unit_shipping_vnd, est_unit_packing_vnd, markup_pct, suggested_unit_price_vnd,
      unit_shipping_vnd, unit_packing_vnd, unit_other_vnd, shipping_override)
    values (
      v_n_id, sc.unit_cost_jpy, sc.fx_rate_jpy_vnd, sc.currency, sc.purchase_date, sc.vendor_id,
      sc.est_unit_shipping_vnd, sc.est_unit_packing_vnd, v_markup,
      public.suggested_unit_price(sc.unit_cost_jpy, sc.fx_rate_jpy_vnd, sc.est_unit_shipping_vnd,
                                  sc.est_unit_packing_vnd, v_markup, v_round),
      sc.unit_shipping_vnd, sc.unit_packing_vnd, sc.unit_other_vnd, sc.shipping_override);
  end if;

  insert into public.order_item_history (order_item_id, field, old_value, new_value, changed_by, note)
  values (v_n_id, 'transferred_from', null, v_t_id::text, v_uid, v_in_note);

  perform pg_catalog.set_config('app.stock_transfer', 'off', true);

  perform public._refresh_order_status(s.sales_order_id);
  perform public._refresh_order_status(v_target);

  return v_n_id;
end;
$$;

-- -----------------------------------------------------------------------------
-- 9. Gợi ý giá khi báo giá — bản 20261214000400 + hệ số giá vốn; trả thêm ref_cost_currency.
--    p_cost_jpy theo tiền tệ giá vốn hiện hành; giá vốn tham khảo quy đổi theo tiền tệ của chính nó.
--    Đổi kiểu trả về (thêm cột) nên phải drop / create lại.
-- -----------------------------------------------------------------------------

drop function public.quotation_price_hint(uuid, uuid, numeric);

create function public.quotation_price_hint(p_customer_id uuid, p_variant_id uuid, p_cost_jpy numeric default null)
returns table (
  ref_cost_jpy             numeric,
  suggested_unit_price_vnd numeric,
  last_price_vnd           numeric,
  ref_cost_currency        text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_fx       numeric := public.current_fx_rate();
  v_factor   numeric := public.cost_fx_rate();
  v_rate     numeric;
  v_cur      text;
  v_weight   int;
  v_ref      numeric;
  v_ref_cur  text;
  v_last     numeric;
  v_markup   numeric;
  v_cost     numeric;
  v_cost_fx  numeric;
  v_ship     numeric;
  v_can_cost  boolean := public.has_permission('finance.view_cost');
  v_can_price boolean := public.has_permission('finance.view_price');
begin
  perform public.require_permission('quote.write');

  select pv.weight_g, pv.ref_cost_jpy, pv.ref_cost_currency, pv.last_price_vnd, p.markup_pct
  into v_weight, v_ref, v_ref_cur, v_last, v_markup
  from public.product_variants pv
  join public.products p on p.id = pv.product_id
  where pv.id = p_variant_id;

  v_markup := coalesce(
    (select coalesce(cu.markup_pct, public.customer_group_markup(cu.group_code))
     from public.customers cu where cu.id = p_customer_id),
    v_markup, public.setting_numeric('default_markup_pct'), 20);

  select c.rate_per_kg, c.rate_currency into v_rate, v_cur
  from public.carriers c
  where c.id = nullif(public.setting_text('default_carrier_id'), '')::uuid;

  -- Cước JPY: tỷ giá thật.
  v_ship := case when v_weight is not null and v_rate is not null
    then round(v_weight / 1000.0 * v_rate * case when v_cur = 'JPY' then v_fx else 1 end) end;

  if v_can_cost then
    if p_cost_jpy is not null then
      v_cost := p_cost_jpy;
      v_cost_fx := v_factor;
    elsif v_ref is not null then
      v_cost := v_ref;
      v_cost_fx := case when coalesce(v_ref_cur, 'JPY') = 'JPY' then v_fx else 1 end;
    end if;
  end if;

  ref_cost_jpy := case when v_can_cost then v_ref end;
  ref_cost_currency := case when v_can_cost and v_ref is not null then coalesce(v_ref_cur, 'JPY') end;
  last_price_vnd := case when v_can_price then v_last end;
  suggested_unit_price_vnd := case when v_can_price and v_cost is not null
    then public.suggested_unit_price(
      v_cost, v_cost_fx, v_ship, coalesce(public.setting_numeric('default_packing_per_unit_vnd'), 10000),
      v_markup, coalesce(public.setting_numeric('price_rounding_vnd'), 5000)) end;
  return next;
end;
$$;

revoke execute on function public.quotation_price_hint(uuid, uuid, numeric) from public, anon;
grant execute on function public.quotation_price_hint(uuid, uuid, numeric) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 10. Đọc giá vốn tham khảo kèm tiền tệ (đổi kiểu trả về → drop / create lại)
-- -----------------------------------------------------------------------------

drop function public.variant_ref_costs(uuid[]);

create function public.variant_ref_costs(p_variant_ids uuid[])
returns table (variant_id uuid, ref_cost_jpy numeric, ref_cost_currency text)
language sql
stable
security definer
set search_path = ''
as $$
  select v.id, v.ref_cost_jpy, case when v.ref_cost_jpy is not null then v.ref_cost_currency end
  from public.product_variants v
  where v.id = any (p_variant_ids)
    and public.has_permission('finance.view_cost');
$$;

revoke execute on function public.variant_ref_costs(uuid[]) from public, anon;
grant execute on function public.variant_ref_costs(uuid[]) to authenticated, service_role;

-- Bản 20261209000500 + ref_cost_currency (cùng điều kiện finance.view_cost với ref_cost_jpy).
drop function public.search_variants(text, int);

create function public.search_variants(p_query text, p_limit int default 10)
returns table (
  variant_id        uuid,
  product_id        uuid,
  sku               text,
  variant_sku       text,
  product_name      text,
  variant_label     text,
  brand_name        text,
  weight_g          int,
  ref_cost_jpy      numeric,
  score             real,
  ref_cost_currency text
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_q     text := public.vn_unaccent(btrim(coalesce(p_query, '')));
  v_limit int := least(greatest(coalesce(p_limit, 10), 1), 50);
  v_cost  boolean;
begin
  perform public.require_permission('product.read');
  v_cost := public.has_permission('finance.view_cost');
  if v_q = '' then
    return;
  end if;

  return query
  with cand as (
    select
      v.id            as c_variant_id,
      p.id            as c_product_id,
      p.sku           as c_sku,
      v.variant_sku   as c_variant_sku,
      p.name_vi       as c_product_name,
      v.label         as c_label,
      b.name          as c_brand,
      v.weight_g      as c_weight,
      public.variant_ref_cost(v.id) as c_cost,
      v.ref_cost_currency as c_cost_cur,
      greatest(
        extensions.word_similarity(
          v_q, public.vn_unaccent(concat_ws(' ', b.name, p.name_vi, p.name_origin, v.label))),
        coalesce((
          select max(extensions.word_similarity(v_q, public.vn_unaccent(a.alias)))
          from public.product_aliases a
          where a.variant_id = v.id), 0),
        case
          when lower(p.sku) = v_q or lower(v.variant_sku) = v_q or v.jan_code = v_q then 1
          when lower(p.sku) like v_q || '%' or lower(v.variant_sku) like v_q || '%' then 0.9
          else 0
        end
      )::real as c_score
    from public.product_variants v
    join public.products p on p.id = v.product_id
    left join public.brands b on b.id = p.brand_id
    where v.is_active and p.is_active
  )
  select
    c_variant_id, c_product_id, c_sku, c_variant_sku, c_product_name, c_label, c_brand, c_weight,
    case when v_cost then c_cost end,
    c_score,
    case when v_cost and c_cost is not null then c_cost_cur end
  from cand
  where c_score >= 0.3
  order by c_score desc, c_product_name, c_label
  limit v_limit;
end;
$$;

revoke execute on function public.search_variants(text, int) from public, anon;
grant execute on function public.search_variants(text, int) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 11. View: thêm cột cost_currency ở CUỐI, cùng điều kiện hiển thị với số tiền giá vốn.
--     create or replace giữ nguyên quyền cấp và tuỳ chọn (ghi lại tuỳ chọn cho rõ).
-- -----------------------------------------------------------------------------

-- 11a. Giá mua từng dòng phiếu mua (bản 20261211000100)
create or replace view public.v_purchase_item_costs
with (security_invoker = false, security_barrier = true)
as
select
  pi.id          as purchase_item_id,
  pi.purchase_id,
  (case when (select public.has_permission('finance.view_cost'))
        then pi.unit_cost_jpy end)::numeric(12, 0) as unit_cost_jpy,
  (case when (select public.has_permission('finance.view_cost'))
        then p.currency end) as cost_currency
from public.purchase_items pi
join public.purchases p on p.id = pi.purchase_id
where (select public.has_permission('purchase.write'))
   or (select public.has_permission('finance.view_cost'));

comment on view public.v_purchase_item_costs is
  'Giá mua từng dòng phiếu mua, theo tiền tệ cost_currency của phiếu. Dòng: như RLS purchase_items_select '
  '(purchase.write hoặc finance.view_cost). unit_cost_jpy / cost_currency = NULL khi thiếu finance.view_cost. '
  'Chạy với quyền chủ sở hữu (bỏ qua RLS): khi đổi RLS purchase_items_select phải sửa WHERE ở đây theo.';

-- 11b. Lịch sử mua theo người bán (bản 20261211000100)
create or replace view public.v_variant_vendor_history
with (security_invoker = false, security_barrier = true)
as
with lines as (
  select
    pi.variant_id,
    p.vendor_id,
    p.purchase_date,
    p.created_at,
    pi.unit_cost_jpy,
    p.currency,
    row_number() over (
      partition by pi.variant_id, p.vendor_id
      order by p.purchase_date desc, p.created_at desc, pi.id desc) as rn,
    count(*) over (partition by pi.variant_id, p.vendor_id) as times_bought
  from public.purchase_items pi
  join public.purchases p on p.id = pi.purchase_id
  where p.status <> 'CANCELLED'
    and p.vendor_id is not null
    and pi.variant_id is not null
    -- Như RLS purchases_select / purchase_items_select (view bỏ qua RLS).
    and ((select public.has_permission('purchase.write'))
         or (select public.has_permission('finance.view_cost')))
)
select
  l.variant_id,
  l.vendor_id,
  v.name as vendor_name,
  l.purchase_date as last_purchase_date,
  (case when (select public.has_permission('finance.view_cost')) then l.unit_cost_jpy end)::numeric(12, 0)
    as last_unit_cost_jpy,
  l.times_bought::int as times_bought,
  (case when (select public.has_permission('finance.view_cost')) then l.currency end) as cost_currency
from lines l
join public.vendors v on v.id = l.vendor_id
where l.rn = 1
  and v.is_active;

comment on view public.v_variant_vendor_history is
  'Mỗi (biến thể, người bán đang hoạt động): lần mua gần nhất và số lần mua, từ phiếu mua chưa huỷ. '
  'Dòng: như RLS phiếu mua (purchase.write hoặc finance.view_cost). last_unit_cost_jpy theo tiền tệ '
  'cost_currency của phiếu; cả hai = NULL khi thiếu finance.view_cost. Chạy với quyền chủ sở hữu (bỏ qua RLS): '
  'khi đổi RLS purchases_select / purchase_items_select phải sửa WHERE ở đây theo.';

-- 11c. Mục báo giá (bản 20261214000400)
create or replace view public.v_quotation_items
with (security_invoker = false, security_barrier = true)
as
select
  qi.id, qi.quotation_id, qi.line_no, qi.requested_text, qi.variant_id, qi.qty, qi.accepted, qi.note,
  p.name_vi as product_name,
  pv.label  as variant_label,
  pv.variant_sku,
  (qi.unit_price_vnd is not null) as has_price,
  (case when (select public.has_permission('finance.view_price'))
        then qi.unit_price_vnd end)::numeric(14, 0) as unit_price_vnd,
  (case when (select public.has_permission('finance.view_cost'))
        then qi.est_unit_cost_jpy end)::numeric(12, 0) as est_unit_cost_jpy,
  (case when (select public.has_permission('finance.view_cost'))
        then qi.cost_currency end) as cost_currency
from public.quotation_items qi
left join public.product_variants pv on pv.id = qi.variant_id
left join public.products p on p.id = pv.product_id
where (select public.has_permission('order.read'));

comment on view public.v_quotation_items is
  'Mục báo giá + giá (NULL khi thiếu finance.view_price / finance.view_cost). est_unit_cost_jpy theo tiền tệ '
  'cost_currency. Chạy với quyền chủ sở hữu: khi đổi RLS quotation_items_select phải sửa WHERE ở đây theo.';

-- 11d. Tài chính dòng đơn (bản 20261210000300). security_invoker: RLS order_item_costs (finance.view_cost)
--      làm cost_currency NULL cùng lúc với unit_cost_jpy.
create or replace view public.v_order_item_financials
with (security_invoker = true)
as
with base as (
  select
    oi.id,
    oi.sales_order_id,
    so.so_number,
    so.customer_id,
    oi.line_no,
    oi.requested_text,
    oi.variant_id,
    oi.qty,
    oi.status,
    oi.price_status,
    pr.unit_price_vnd,
    coalesce(pr.has_price, false) as has_price,
    oi.batch_id,
    oi.needs_review,
    oi.review_reason,
    c.unit_cost_jpy,
    c.fx_rate_jpy_vnd,
    c.purchase_date,
    sp.suggested_unit_price_vnd,
    c.unit_shipping_vnd,
    c.unit_packing_vnd,
    coalesce(c.unit_other_vnd, 0) as unit_other_vnd,
    round(c.unit_cost_jpy * c.fx_rate_jpy_vnd) as unit_cost_vnd,
    c.currency as cost_currency
  from public.order_items oi
  join public.sales_orders so on so.id = oi.sales_order_id
  left join public.v_order_item_prices pr on pr.order_item_id = oi.id
  left join public.order_item_costs c on c.order_item_id = oi.id
  left join public.v_order_item_suggested_prices sp on sp.order_item_id = oi.id
),
calc as (
  select
    b.*,
    (b.price_status = 'ACCEPTED'
      and b.status not in ('CANCELLED', 'RETURNED')
      and b.has_price
      and b.unit_cost_jpy is not null
      and b.fx_rate_jpy_vnd is not null
      and b.unit_shipping_vnd is not null
      and b.unit_packing_vnd is not null) as is_complete,
    case when b.unit_price_vnd is not null then b.qty * b.unit_price_vnd end as line_amount_vnd,
    case
      when b.price_status = 'ACCEPTED' and b.status not in ('CANCELLED', 'RETURNED')
      then b.qty * b.unit_price_vnd
    end as revenue_vnd,
    case
      when b.unit_cost_vnd is not null and b.unit_shipping_vnd is not null and b.unit_packing_vnd is not null
      then b.qty * (b.unit_cost_vnd + b.unit_shipping_vnd + b.unit_packing_vnd + b.unit_other_vnd)
    end as total_cost_raw,
    (select public.has_permission('finance.view_profit')) as can_profit,
    (select public.has_permission('finance.view_price')) as can_price
  from base b
)
select
  calc.id,
  calc.sales_order_id,
  calc.so_number,
  calc.customer_id,
  calc.line_no,
  calc.requested_text,
  calc.variant_id,
  calc.qty,
  calc.status,
  calc.price_status,
  calc.unit_price_vnd,
  calc.batch_id,
  calc.needs_review,
  calc.review_reason,
  calc.unit_cost_jpy,
  calc.fx_rate_jpy_vnd,
  calc.purchase_date,
  calc.suggested_unit_price_vnd,
  calc.unit_shipping_vnd,
  calc.unit_packing_vnd,
  calc.unit_other_vnd,
  calc.unit_cost_vnd,
  calc.is_complete,
  case when calc.can_price then calc.line_amount_vnd end as line_amount_vnd,
  case when calc.can_price then calc.revenue_vnd end as revenue_vnd,
  case when calc.can_profit then calc.total_cost_raw end as total_cost_vnd,
  case
    when calc.is_complete and calc.can_profit and calc.can_price
    then calc.revenue_vnd - calc.total_cost_raw
  end as gross_profit_vnd,
  case
    when calc.is_complete and calc.revenue_vnd > 0 and calc.can_profit and calc.can_price
    then round((calc.revenue_vnd - calc.total_cost_raw) / calc.revenue_vnd, 4)
  end as margin,
  calc.cost_currency
from calc;

comment on view public.v_order_item_financials is
  'Doanh thu / chi phí / lợi nhuận từng dòng đơn. Dòng thiếu dữ liệu không bị ước đoán (is_complete = false). '
  'unit_cost_jpy theo tiền tệ cost_currency; unit_cost_vnd = unit_cost_jpy × fx_rate_jpy_vnd (hệ số đã chốt). '
  'unit_price_vnd / line_amount_vnd / revenue_vnd = NULL khi thiếu finance.view_price; '
  'suggested_unit_price_vnd = NULL khi thiếu finance.view_cost hoặc finance.view_price; '
  'total_cost_vnd = NULL khi thiếu finance.view_profit; gross_profit_vnd / margin cần cả hai.';

-- 11e. Chi tiết dòng đơn (bản 20261209000300): liệt kê tường minh cột cũ của f.* rồi thêm cost_currency.
create or replace view public.v_order_item_details
with (security_invoker = true)
as
select
  f.id, f.sales_order_id, f.so_number, f.customer_id, f.line_no, f.requested_text, f.variant_id, f.qty,
  f.status, f.price_status, f.unit_price_vnd, f.batch_id, f.needs_review, f.review_reason,
  f.unit_cost_jpy, f.fx_rate_jpy_vnd, f.purchase_date, f.suggested_unit_price_vnd,
  f.unit_shipping_vnd, f.unit_packing_vnd, f.unit_other_vnd, f.unit_cost_vnd, f.is_complete,
  f.line_amount_vnd, f.revenue_vnd, f.total_cost_vnd, f.gross_profit_vnd, f.margin,
  p.name_vi        as product_name,
  pv.label         as variant_label,
  pv.variant_sku,
  br.name          as brand_name,
  pv.weight_g,
  cu.name          as customer_name,
  bt.code          as batch_code,
  vd.name          as vendor_name,
  c.est_unit_shipping_vnd,
  c.est_unit_packing_vnd,
  c.markup_pct,
  oi.quoted_at,
  oi.accepted_at,
  oi.accept_note,
  so.order_date,
  oi.note,
  c.shipping_override,
  cu.code          as customer_code,
  f.cost_currency
from public.v_order_item_financials f
join public.order_items oi on oi.id = f.id
join public.sales_orders so on so.id = f.sales_order_id
left join public.customers cu on cu.id = f.customer_id
left join public.product_variants pv on pv.id = f.variant_id
left join public.products p on p.id = pv.product_id
left join public.brands br on br.id = p.brand_id
left join public.batches bt on bt.id = f.batch_id
left join public.order_item_costs c on c.order_item_id = f.id
left join public.vendors vd on vd.id = c.vendor_id;

comment on view public.v_order_item_details is
  'Dòng đơn + tài chính + tên sản phẩm / khách / đợt / người bán. Dùng cho danh sách và báo cáo. '
  'unit_cost_jpy theo tiền tệ cost_currency.';

-- 11f. Chờ báo giá / chờ khách phản hồi (bản 20261209000300): cột cũ của d.* rồi cột riêng, cost_currency cuối.
create or replace view public.v_quote_queue
with (security_invoker = true)
as
select
  d.id, d.sales_order_id, d.so_number, d.customer_id, d.line_no, d.requested_text, d.variant_id, d.qty,
  d.status, d.price_status, d.unit_price_vnd, d.batch_id, d.needs_review, d.review_reason,
  d.unit_cost_jpy, d.fx_rate_jpy_vnd, d.purchase_date, d.suggested_unit_price_vnd,
  d.unit_shipping_vnd, d.unit_packing_vnd, d.unit_other_vnd, d.unit_cost_vnd, d.is_complete,
  d.line_amount_vnd, d.revenue_vnd, d.total_cost_vnd, d.gross_profit_vnd, d.margin,
  d.product_name, d.variant_label, d.variant_sku, d.brand_name, d.weight_g, d.customer_name, d.batch_code,
  d.vendor_name, d.est_unit_shipping_vnd, d.est_unit_packing_vnd, d.markup_pct, d.quoted_at, d.accepted_at,
  d.accept_note, d.order_date, d.note, d.shipping_override, d.customer_code,
  (current_date - d.purchase_date) as days_since_purchase,
  d.cost_currency
from public.v_order_item_details d
where d.status in ('PURCHASED', 'PACKED', 'SHIPPED', 'ARRIVED_VN')
  and d.price_status in ('NOT_PRICED', 'REJECTED');

create or replace view public.v_quote_waiting
with (security_invoker = true)
as
select
  d.id, d.sales_order_id, d.so_number, d.customer_id, d.line_no, d.requested_text, d.variant_id, d.qty,
  d.status, d.price_status, d.unit_price_vnd, d.batch_id, d.needs_review, d.review_reason,
  d.unit_cost_jpy, d.fx_rate_jpy_vnd, d.purchase_date, d.suggested_unit_price_vnd,
  d.unit_shipping_vnd, d.unit_packing_vnd, d.unit_other_vnd, d.unit_cost_vnd, d.is_complete,
  d.line_amount_vnd, d.revenue_vnd, d.total_cost_vnd, d.gross_profit_vnd, d.margin,
  d.product_name, d.variant_label, d.variant_sku, d.brand_name, d.weight_g, d.customer_name, d.batch_code,
  d.vendor_name, d.est_unit_shipping_vnd, d.est_unit_packing_vnd, d.markup_pct, d.quoted_at, d.accepted_at,
  d.accept_note, d.order_date, d.note, d.shipping_override, d.customer_code,
  floor(extract(epoch from (now() - d.quoted_at)) / 86400)::int as days_waiting,
  coalesce(
    floor(extract(epoch from (now() - d.quoted_at)) / 86400)
      >= coalesce(public.setting_numeric('quote_reminder_days'), 3),
    false) as is_overdue,
  d.cost_currency
from public.v_order_item_details d
where d.price_status = 'QUOTED'
  and d.status not in ('CANCELLED', 'RETURNED');

-- -----------------------------------------------------------------------------
-- 12. save_quotation — bản 20261214000400: thông báo không gắn với JPY, ghi tiền tệ giá vốn của mục.
--     Sửa báo giá ghi lại toàn bộ mục, nên mục được ghi theo tiền tệ giá vốn hiện hành.
--     p_currency (tuỳ chọn): như create_purchase, khác cost_currency() thì từ chối. Đổi chữ ký → drop bản cũ.
-- -----------------------------------------------------------------------------

drop function public.save_quotation(uuid, uuid, uuid, date, date, text, numeric, text, jsonb);

create function public.save_quotation(
  p_id          uuid,
  p_customer_id uuid,
  p_owner_id    uuid,
  p_quote_date  date,
  p_valid_until date,
  p_channel     text,
  p_deposit_pct numeric,
  p_note        text,
  p_items       jsonb,
  p_currency    text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id      uuid := coalesce(p_id, gen_random_uuid());
  v_date    date := coalesce(p_quote_date, (now() at time zone 'Asia/Ho_Chi_Minh')::date);
  v_owner   uuid := coalesce(p_owner_id, (select auth.uid()));
  v_cur     text := public.cost_currency();
  v_status  text;
  v_item    jsonb;
  v_idx     bigint;
  v_text    text;
  v_variant uuid;
  v_qty     numeric;
  v_price   numeric;
  v_cost    numeric;
begin
  perform public.require_permission('quote.write');
  perform public.require_permission('order.read');
  if p_currency is not null and p_currency is distinct from v_cur then
    raise exception 'Tiền tệ giá mua vừa được đổi; hãy tải lại trang và nhập lại giá';
  end if;
  if not exists (select 1 from public.customers c where c.id = p_customer_id) then
    raise exception 'Không tìm thấy khách hàng';
  end if;
  if v_owner is not null and not exists (select 1 from public.profiles p where p.id = v_owner and p.is_active) then
    raise exception 'Người phụ trách không tồn tại hoặc đã bị khoá';
  end if;
  if p_valid_until is not null and p_valid_until < v_date then
    raise exception 'Ngày hết hiệu lực phải từ ngày báo giá trở đi';
  end if;
  if p_deposit_pct is not null and (p_deposit_pct < 0 or p_deposit_pct > 100) then
    raise exception '%% cọc phải trong khoảng 0–100';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Cần ít nhất một dòng để báo giá';
  end if;

  if p_id is null then
    insert into public.quotations (
      id, customer_id, quote_date, valid_until, channel, deposit_pct, owner_id, created_by, note)
    values (
      v_id, p_customer_id, v_date, p_valid_until, coalesce(nullif(btrim(p_channel), ''), 'zalo'),
      coalesce(p_deposit_pct, public.setting_numeric('default_deposit_pct'), 0),
      v_owner, (select auth.uid()), nullif(btrim(p_note), ''));
  else
    -- Sửa = ghi lại toàn bộ mục: người không thấy giá / giá vốn mà lưu sẽ xoá mất các số đó.
    perform public.require_permission('finance.view_price');
    perform public.require_permission('finance.view_cost');
    select q.status into v_status from public.quotations q where q.id = p_id for update;
    if not found then
      raise exception 'Không tìm thấy báo giá';
    end if;
    if v_status not in ('DRAFT', 'SENT') then
      raise exception 'Báo giá đã kết thúc, không sửa được';
    end if;
    update public.quotations set
      customer_id = p_customer_id, quote_date = v_date, valid_until = p_valid_until,
      channel = coalesce(nullif(btrim(p_channel), ''), 'zalo'),
      deposit_pct = coalesce(p_deposit_pct, deposit_pct),
      owner_id = v_owner, note = nullif(btrim(p_note), ''),
      status = 'DRAFT', status_note = null, status_at = now(), status_by = (select auth.uid())
    where id = p_id;
    delete from public.quotation_items where quotation_id = p_id;
  end if;

  for v_item, v_idx in
    select t.e, t.i from jsonb_array_elements(p_items) with ordinality as t(e, i)
  loop
    v_variant := nullif(btrim(v_item ->> 'variant_id'), '')::uuid;
    v_text := nullif(btrim(v_item ->> 'requested_text'), '');
    v_qty := coalesce(nullif(btrim(v_item ->> 'qty'), '')::numeric, 1);
    v_price := nullif(btrim(v_item ->> 'unit_price_vnd'), '')::numeric;
    v_cost := nullif(btrim(v_item ->> 'est_unit_cost_jpy'), '')::numeric;
    if v_qty <= 0 then
      raise exception 'Dòng %: số lượng phải lớn hơn 0', v_idx;
    end if;
    if v_price < 0 or v_price <> trunc(v_price) then
      raise exception 'Dòng %: giá bán phải là số nguyên VND ≥ 0', v_idx;
    end if;
    if v_cost < 0 or v_cost <> trunc(v_cost) or v_cost >= 1000000000000 then
      raise exception 'Dòng %: đơn giá mua phải là số nguyên ≥ 0', v_idx;
    end if;
    if v_variant is not null then
      select coalesce(v_text, p.name_vi || case when v.label <> 'Mặc định' then ' ' || v.label else '' end)
      into v_text
      from public.product_variants v
      join public.products p on p.id = v.product_id
      where v.id = v_variant;
      if not found then
        raise exception 'Dòng %: không tìm thấy sản phẩm / biến thể đang bán', v_idx;
      end if;
    end if;
    if v_text is null then
      raise exception 'Dòng %: thiếu nội dung khách đặt', v_idx;
    end if;
    insert into public.quotation_items (
      quotation_id, line_no, requested_text, variant_id, qty, est_unit_cost_jpy, cost_currency, unit_price_vnd, note)
    values (v_id, v_idx, v_text, v_variant, v_qty, v_cost, v_cur, v_price, nullif(btrim(v_item ->> 'note'), ''));
  end loop;

  return v_id;
end;
$$;

revoke execute on function
  public.save_quotation(uuid, uuid, uuid, date, date, text, numeric, text, jsonb, text)
from public, anon;
grant execute on function
  public.save_quotation(uuid, uuid, uuid, date, date, text, numeric, text, jsonb, text)
to authenticated, service_role;
