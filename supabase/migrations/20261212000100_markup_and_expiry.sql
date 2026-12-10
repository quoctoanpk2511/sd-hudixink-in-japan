-- =============================================================================
-- A. % lãi (markup): quyền riêng settings.markup + % theo nhóm khách
-- B. Hạn sử dụng (tuỳ chọn) theo mục đơn hàng, cảnh báo trước 7 ngày
--
-- Quyết định 2026-12-10 (PLAN §10 #18–#20): Admin JP và Admin VN đều chỉnh được % lãi; Super Admin bật / tắt
-- quyền ở /admin/roles. Mặc định vẫn 20%. Không tính lại chứng từ cũ (markup_pct đã chốt trên dòng).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- A1. Quyền
-- -----------------------------------------------------------------------------
insert into public.permissions (code, module, description) values
  ('settings.markup', 'settings', 'Sửa % lãi (mặc định và theo nhóm khách)')
on conflict (code) do nothing;

insert into public.role_permissions (role_id, permission_code)
select r.id, 'settings.markup'
from public.roles r
where r.code in ('super_admin', 'admin_jp', 'admin_vn')
on conflict do nothing;

-- -----------------------------------------------------------------------------
-- A2. Cài đặt + ràng buộc giá trị
-- -----------------------------------------------------------------------------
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
  end if;
  return new;
end;
$$;

insert into public.app_settings (key, value, description) values
  ('markup_pct_retail',    '""', '% lãi nhóm Khách lẻ; "" = dùng % sản phẩm / mặc định'),
  ('markup_pct_wholesale', '""', '% lãi nhóm Khách sỉ; "" = dùng % sản phẩm / mặc định'),
  ('markup_pct_family',    '""', '% lãi nhóm Người nhà; "" = dùng % sản phẩm / mặc định'),
  ('expiry_warning_days',  '7',  'Cảnh báo hạn sử dụng trước bao nhiêu ngày')
on conflict (key) do nothing;

drop policy app_settings_update on public.app_settings;
create policy app_settings_update on public.app_settings
  for update to authenticated
  using (
    (select public.has_permission('settings.write'))
    or (key = 'fx_rate_jpy_vnd' and (select public.has_permission('settings.fx')))
    or (key in ('default_markup_pct', 'markup_pct_retail', 'markup_pct_wholesale', 'markup_pct_family')
        and (select public.has_permission('settings.markup')))
  )
  with check (
    (select public.has_permission('settings.write'))
    or (key = 'fx_rate_jpy_vnd' and (select public.has_permission('settings.fx')))
    or (key in ('default_markup_pct', 'markup_pct_retail', 'markup_pct_wholesale', 'markup_pct_family')
        and (select public.has_permission('settings.markup')))
  );

-- Người chỉ có settings.markup chỉ xem lịch sử của % lãi.
drop policy app_settings_history_select on public.app_settings_history;
create policy app_settings_history_select on public.app_settings_history
  for select to authenticated
  using (
    (select public.has_permission('settings.write'))
    or (select public.has_permission('settings.fx'))
    or (key in ('default_markup_pct', 'markup_pct_retail', 'markup_pct_wholesale', 'markup_pct_family')
        and (select public.has_permission('settings.markup')))
  );

-- -----------------------------------------------------------------------------
-- A3. Thứ tự ưu tiên: khách → nhóm khách → sản phẩm → mặc định (PLAN §3.8)
-- -----------------------------------------------------------------------------
create or replace function public.customer_group_markup(p_group text)
returns numeric
language sql
stable
set search_path = ''
as $$
  select nullif(value #>> '{}', '')::numeric
  from public.app_settings
  where key = 'markup_pct_' || p_group;
$$;

comment on function public.customer_group_markup(text) is
  '% lãi của nhóm khách (retail / wholesale / family); NULL = chưa đặt.';
revoke execute on function public.customer_group_markup(text) from public, anon;
grant execute on function public.customer_group_markup(text) to authenticated, service_role;

-- Giữ nguyên bản ở 20261210000300, chỉ thêm nhóm khách vào thứ tự ưu tiên.
create or replace function public.create_purchase(
  p_vendor_id     uuid,
  p_purchase_date date,
  p_note          text,
  p_items         jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id        uuid := gen_random_uuid();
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
  if p_vendor_id is not null and not exists (select 1 from public.vendors v where v.id = p_vendor_id) then
    raise exception 'Không tìm thấy người bán';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Phiếu mua phải có ít nhất một dòng';
  end if;

  insert into public.purchases (id, vendor_id, purchase_date, fx_rate_jpy_vnd, note)
  values (v_id, p_vendor_id, v_date, v_fx, nullif(btrim(p_note), ''));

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

    v_cost := nullif(btrim(v_item ->> 'unit_cost_jpy'), '')::numeric;
    if v_cost is null or v_cost < 0 or v_cost <> trunc(v_cost) then
      raise exception 'Dòng %: đơn giá JPY phải là số nguyên ≥ 0', v_idx;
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

    v_ship := case
      when v_weight is not null and v_rate is not null
      then round(v_weight / 1000.0 * v_rate * case when v_rate_cur = 'JPY' then v_fx else 1 end)
    end;

    v_suggested := public.suggested_unit_price(v_cost, v_fx, v_ship, v_pack, v_markup, v_round);

    perform pg_catalog.set_config('app.trusted_write', 'on', true);
    insert into public.purchase_items (purchase_id, order_item_id, variant_id, qty, unit_cost_jpy)
    values (v_id, v_oi_id, v_variant, v_qty, v_cost);

    insert into public.order_item_costs as c (
      order_item_id, unit_cost_jpy, fx_rate_jpy_vnd, purchase_date, vendor_id,
      est_unit_shipping_vnd, est_unit_packing_vnd, markup_pct, suggested_unit_price_vnd)
    values (
      v_oi_id, v_cost, v_fx, v_date, p_vendor_id,
      v_ship, v_pack, v_markup, v_suggested)
    on conflict (order_item_id) do update set
      unit_cost_jpy            = excluded.unit_cost_jpy,
      fx_rate_jpy_vnd          = excluded.fx_rate_jpy_vnd,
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
      update public.product_variants set ref_cost_jpy = v_cost where id = v_variant;
    end if;
  end loop;

  return v_id;
end;
$$;

-- Giữ nguyên bản ở 20261211000200, chỉ thêm nhóm khách vào thứ tự ưu tiên.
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
        order_item_id, unit_cost_jpy, fx_rate_jpy_vnd, purchase_date, vendor_id,
        est_unit_shipping_vnd, est_unit_packing_vnd, markup_pct, suggested_unit_price_vnd,
        unit_shipping_vnd, unit_packing_vnd, unit_other_vnd, shipping_override)
      values (
        v_t_id, sc.unit_cost_jpy, sc.fx_rate_jpy_vnd, sc.purchase_date, sc.vendor_id,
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

    insert into public.order_item_costs (
      order_item_id, unit_cost_jpy, fx_rate_jpy_vnd, purchase_date, vendor_id,
      est_unit_shipping_vnd, est_unit_packing_vnd, markup_pct, suggested_unit_price_vnd,
      unit_shipping_vnd, unit_packing_vnd, unit_other_vnd, shipping_override)
    values (
      v_n_id, sc.unit_cost_jpy, sc.fx_rate_jpy_vnd, sc.purchase_date, sc.vendor_id,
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
-- B. Hạn sử dụng: tuỳ chọn, không chặn luồng nào
-- -----------------------------------------------------------------------------
create table public.order_item_expiries (
  order_item_id uuid primary key references public.order_items (id) on delete cascade,
  expiry_date   date not null,
  updated_by    uuid references public.profiles (id) default auth.uid(),
  updated_at    timestamptz not null default now()
);
comment on table public.order_item_expiries is 'Hạn sử dụng của hàng trong mục đơn (tuỳ chọn). Không có dòng = chưa ghi.';

create trigger order_item_expiries_set_updated_at
  before update on public.order_item_expiries
  for each row execute function public.set_updated_at();

alter table public.order_item_expiries enable row level security;
revoke all on public.order_item_expiries from anon;
grant select, insert, update, delete on public.order_item_expiries to authenticated;
grant all on public.order_item_expiries to service_role;

create policy order_item_expiries_select on public.order_item_expiries
  for select to authenticated using ((select public.has_permission('order.read')));
create policy order_item_expiries_insert on public.order_item_expiries
  for insert to authenticated with check (
    (select public.has_permission('order.update')) or (select public.has_permission('status.jp'))
    or (select public.has_permission('status.vn')));
create policy order_item_expiries_update on public.order_item_expiries
  for update to authenticated
  using (
    (select public.has_permission('order.update')) or (select public.has_permission('status.jp'))
    or (select public.has_permission('status.vn')))
  with check (
    (select public.has_permission('order.update')) or (select public.has_permission('status.jp'))
    or (select public.has_permission('status.vn')));
create policy order_item_expiries_delete on public.order_item_expiries
  for delete to authenticated using (
    (select public.has_permission('order.update')) or (select public.has_permission('status.jp'))
    or (select public.has_permission('status.vn')));

-- Hàng tồn chuyển sang khách khác vẫn là món đó: hạn sử dụng đi theo. Khi chỉ chuyển một phần, dòng trung gian
-- (TRANSFERRED) vừa được tách chưa có hạn, nên lấy thêm từ dòng gốc qua lịch sử 'transferred_to'.
create or replace function public.copy_item_expiry()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.order_item_expiries (order_item_id, expiry_date)
  select new.id, e.expiry_date
  from public.order_item_expiries e
  where e.order_item_id = new.transferred_from_item_id
     or e.order_item_id = (
       select h.order_item_id from public.order_item_history h
       where h.field = 'transferred_to' and h.old_value = new.transferred_from_item_id::text
       limit 1)
  limit 1
  on conflict (order_item_id) do nothing;
  return null;
end;
$$;
revoke execute on function public.copy_item_expiry() from public, anon, authenticated;

create trigger order_items_copy_expiry
  after insert on public.order_items
  for each row when (new.transferred_from_item_id is not null)
  execute function public.copy_item_expiry();

-- Hàng còn trong tay shop và còn ≤ expiry_warning_days ngày (kể cả đã quá hạn) thì cảnh báo.
create view public.v_item_expiry
with (security_invoker = true)
as
select
  e.order_item_id,
  e.expiry_date,
  (e.expiry_date - d.today) as days_left,
  (oi.status not in ('DELIVERED', 'COMPLETED', 'CANCELLED', 'RETURNED', 'TRANSFERRED')
    and e.expiry_date - d.today <= coalesce(public.setting_numeric('expiry_warning_days'), 7)) as is_warning
from public.order_item_expiries e
join public.order_items oi on oi.id = e.order_item_id
cross join (select (now() at time zone 'Asia/Ho_Chi_Minh')::date as today) d;

comment on view public.v_item_expiry is
  'Hạn sử dụng theo mục đơn: số ngày còn lại và cờ cảnh báo (chưa giao, còn ≤ expiry_warning_days ngày).';
revoke all on public.v_item_expiry from anon;
grant select on public.v_item_expiry to authenticated, service_role;
