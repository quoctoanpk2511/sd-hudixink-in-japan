-- =============================================================================
-- 0450 · Guard ở tầng DB (bổ sung cho RLS)
-- RLS chỉ kiểm tra theo DÒNG. Các trigger dưới đây kiểm tra theo CỘT / BƯỚC trạng thái,
-- để người có một quyền hẹp (vd. status.jp) không sửa được giá bán, giá vốn, tỷ giá…
--
-- Quy ước: auth.uid() IS NULL = ngữ cảnh tin cậy (postgres, service_role, migration, seed)
-- → bỏ qua guard. anon không có policy nào nên không thể ghi.
-- =============================================================================

create or replace function public.require_permission(perm text)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.has_permission(perm) then
    raise exception using errcode = '42501', message = format('Bạn không có quyền %s', perm);
  end if;
end;
$$;

create or replace function public.require_any_permission(perms text[])
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from unnest(perms) p where public.has_permission(p)) then
    raise exception using errcode = '42501',
      message = format('Bạn không có quyền (cần một trong: %s)', array_to_string(perms, ', '));
  end if;
end;
$$;

revoke execute on function public.require_permission(text) from public, anon;
revoke execute on function public.require_any_permission(text[]) from public, anon;
grant execute on function public.require_permission(text) to authenticated, service_role;
grant execute on function public.require_any_permission(text[]) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 1. Số chứng từ: luôn do hệ thống cấp, không nhận giá trị từ client, không sửa được
-- -----------------------------------------------------------------------------

create or replace function public.assign_document_number()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_col     text := tg_argv[0];
  v_object  text := tg_argv[1];
  v_trusted boolean := (select auth.uid()) is null;
begin
  if tg_op = 'INSERT' then
    -- Ngữ cảnh tin cậy (vd. import dữ liệu cũ) được giữ số có sẵn.
    if not v_trusted or (to_jsonb(new) ->> v_col) is null then
      new := jsonb_populate_record(new, jsonb_build_object(v_col, public.next_document_number(v_object)));
    end if;
  elsif (to_jsonb(new) ->> v_col) is distinct from (to_jsonb(old) ->> v_col) then
    raise exception 'Không được sửa số chứng từ (%)', v_col;
  end if;
  return new;
end;
$$;

create trigger a_assign_number before insert or update on public.products
  for each row execute function public.assign_document_number('sku', 'product');
create trigger a_assign_number before insert or update on public.product_variants
  for each row execute function public.assign_document_number('variant_sku', 'variant');
create trigger a_assign_number before insert or update on public.customers
  for each row execute function public.assign_document_number('code', 'customer');
create trigger a_assign_number before insert or update on public.vendors
  for each row execute function public.assign_document_number('code', 'vendor');
create trigger a_assign_number before insert or update on public.carriers
  for each row execute function public.assign_document_number('code', 'carrier');
create trigger a_assign_number before insert or update on public.batches
  for each row execute function public.assign_document_number('code', 'batch');
create trigger a_assign_number before insert or update on public.sales_orders
  for each row execute function public.assign_document_number('so_number', 'sales_order');
create trigger a_assign_number before insert or update on public.purchases
  for each row execute function public.assign_document_number('po_number', 'purchase');

-- -----------------------------------------------------------------------------
-- 2. Dòng đơn hàng: ai được đổi cột nào / chuyển sang trạng thái nào (PLAN §3.2, §7.3)
-- Thứ tự chuyển trạng thái chi tiết (state machine) làm ở Giai đoạn 1.
-- -----------------------------------------------------------------------------

create or replace function public.guard_order_item()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.status not in ('WISHLIST', 'CONFIRMED')
       or new.price_status <> 'NOT_PRICED'
       or new.unit_price_vnd is not null
       or new.quoted_at is not null or new.accepted_at is not null
       or new.batch_id is not null then
      raise exception 'Dòng đơn mới phải ở trạng thái Wishlist / Đã chốt, chưa có giá và chưa gán đợt';
    end if;
    return new;
  end if;

  -- Nội dung dòng
  if new.sales_order_id is distinct from old.sales_order_id
     or new.line_no is distinct from old.line_no
     or new.requested_text is distinct from old.requested_text
     or new.variant_id is distinct from old.variant_id
     or new.qty is distinct from old.qty
     or new.note is distinct from old.note then
    perform public.require_permission('order.update');
  end if;

  if new.needs_review is distinct from old.needs_review
     or new.review_reason is distinct from old.review_reason then
    perform public.require_any_permission(array['order.update', 'status.jp', 'quote.write']);
  end if;

  if new.batch_id is distinct from old.batch_id then
    perform public.require_permission('batch.write');
  end if;

  -- Trạng thái hàng: quyền theo trạng thái đích
  if new.status is distinct from old.status then
    perform public.require_permission(case new.status
      when 'WISHLIST'     then 'order.update'
      when 'CONFIRMED'    then 'order.update'
      when 'PURCHASED'    then 'status.jp'
      when 'OUT_OF_STOCK' then 'status.jp'
      when 'PACKED'       then 'status.jp'
      when 'SHIPPED'      then 'status.jp'
      when 'ARRIVED_VN'   then 'status.vn'
      when 'DELIVERED'    then 'status.vn'
      when 'COMPLETED'    then 'status.vn'
      when 'CANCELLED'    then 'order.cancel'
      when 'RETURNED'     then 'order.cancel'
    end);
  end if;

  -- Giá bán
  if new.unit_price_vnd is distinct from old.unit_price_vnd then
    perform public.require_permission('quote.write');
    if new.price_status = 'ACCEPTED' then
      raise exception 'Giá khách đã đồng ý không sửa trực tiếp được; hãy báo giá lại (Đã báo giá)';
    end if;
  end if;

  if new.price_status is distinct from old.price_status then
    if new.price_status in ('NOT_PRICED', 'QUOTED') then
      perform public.require_permission('quote.write');
    else
      perform public.require_permission('quote.accept');
    end if;
  end if;

  if new.accept_note is distinct from old.accept_note then
    perform public.require_permission('quote.accept');
  end if;

  -- Dấu vết báo giá / đồng ý do hệ thống ghi, không nhận từ client
  if new.price_status is distinct from old.price_status and new.price_status = 'QUOTED' then
    new.quoted_at := now();
    new.quoted_by := v_uid;
    new.accepted_at := null;
    new.accepted_by := null;
  elsif new.price_status is distinct from old.price_status and new.price_status in ('ACCEPTED', 'REJECTED') then
    new.quoted_at := old.quoted_at;
    new.quoted_by := old.quoted_by;
    new.accepted_at := now();
    new.accepted_by := v_uid;
  else
    new.quoted_at := old.quoted_at;
    new.quoted_by := old.quoted_by;
    new.accepted_at := old.accepted_at;
    new.accepted_by := old.accepted_by;
  end if;

  return new;
end;
$$;

create trigger b_guard before insert or update on public.order_items
  for each row execute function public.guard_order_item();

-- -----------------------------------------------------------------------------
-- 3. Giá vốn / chi phí của dòng đơn
-- -----------------------------------------------------------------------------

create or replace function public.guard_order_item_cost()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_is_insert boolean := tg_op = 'INSERT';
begin
  if (select auth.uid()) is null then
    return new;
  end if;

  if new.order_item_id is distinct from (case when v_is_insert then new.order_item_id else old.order_item_id end) then
    raise exception 'Không đổi được dòng đơn của bản ghi chi phí';
  end if;

  -- Snapshot giá vốn từ phiếu mua
  if (v_is_insert and (new.unit_cost_jpy is not null or new.fx_rate_jpy_vnd is not null
                       or new.purchase_date is not null or new.vendor_id is not null))
     or (not v_is_insert and (new.unit_cost_jpy is distinct from old.unit_cost_jpy
                              or new.fx_rate_jpy_vnd is distinct from old.fx_rate_jpy_vnd
                              or new.purchase_date is distinct from old.purchase_date
                              or new.vendor_id is distinct from old.vendor_id)) then
    perform public.require_permission('purchase.write');
  end if;

  -- Tỷ giá phải là tỷ giá hiện hành hoặc tỷ giá của một phiếu mua chứa dòng này (PLAN §3.7)
  if new.fx_rate_jpy_vnd is not null
     and (v_is_insert or new.fx_rate_jpy_vnd is distinct from old.fx_rate_jpy_vnd)
     and not public.has_permission('settings.write')
     and new.fx_rate_jpy_vnd <> public.current_fx_rate()
     and not exists (
       select 1
       from public.purchase_items pi
       join public.purchases p on p.id = pi.purchase_id
       where pi.order_item_id = new.order_item_id
         and p.status = 'OPEN'
         and p.fx_rate_jpy_vnd = new.fx_rate_jpy_vnd
     ) then
    raise exception 'Tỷ giá % không khớp tỷ giá hiện hành hay tỷ giá của phiếu mua', new.fx_rate_jpy_vnd;
  end if;

  -- Ước tính để gợi ý giá
  if (v_is_insert and (new.est_unit_shipping_vnd is not null or new.est_unit_packing_vnd is not null
                       or new.markup_pct is not null or new.suggested_unit_price_vnd is not null))
     or (not v_is_insert and (new.est_unit_shipping_vnd is distinct from old.est_unit_shipping_vnd
                              or new.est_unit_packing_vnd is distinct from old.est_unit_packing_vnd
                              or new.markup_pct is distinct from old.markup_pct
                              or new.suggested_unit_price_vnd is distinct from old.suggested_unit_price_vnd)) then
    perform public.require_any_permission(array['quote.write', 'purchase.write']);
  end if;

  -- Chi phí thực tế phân bổ từ đợt
  if (v_is_insert and (new.unit_shipping_vnd is not null or new.unit_packing_vnd is not null
                       or new.unit_other_vnd is not null or new.shipping_override))
     or (not v_is_insert and (new.unit_shipping_vnd is distinct from old.unit_shipping_vnd
                              or new.unit_packing_vnd is distinct from old.unit_packing_vnd
                              or new.unit_other_vnd is distinct from old.unit_other_vnd
                              or new.shipping_override is distinct from old.shipping_override)) then
    perform public.require_permission('batch.write');
  end if;

  return new;
end;
$$;

create trigger b_guard before insert or update on public.order_item_costs
  for each row execute function public.guard_order_item_cost();

-- -----------------------------------------------------------------------------
-- 4. Phiếu mua: tỷ giá là snapshot của tỷ giá hiện hành, không tự đặt / sửa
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
  if tg_op = 'INSERT' and new.fx_rate_jpy_vnd <> public.current_fx_rate() then
    raise exception 'Phiếu mua phải dùng tỷ giá hiện hành (%)', public.current_fx_rate();
  end if;
  if tg_op = 'UPDATE' and new.fx_rate_jpy_vnd is distinct from old.fx_rate_jpy_vnd then
    raise exception 'Không sửa được tỷ giá đã chốt trên phiếu mua';
  end if;
  return new;
end;
$$;

create trigger b_guard before insert or update on public.purchases
  for each row execute function public.guard_purchase();

-- -----------------------------------------------------------------------------
-- 5. Luôn còn ít nhất một Super Admin đang hoạt động
-- -----------------------------------------------------------------------------

create or replace function public.protect_last_super_admin()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_super     uuid;
  v_remaining int;
begin
  select id into v_super from public.roles where code = 'super_admin';
  if old.role_id = v_super
     and (tg_op = 'DELETE' or new.role_id is distinct from old.role_id or new.user_id is distinct from old.user_id) then
    select count(*) into v_remaining
    from public.user_roles ur
    join public.profiles p on p.id = ur.user_id
    where ur.role_id = v_super
      and p.is_active
      and not (ur.user_id = old.user_id and ur.role_id = old.role_id);
    if v_remaining = 0 then
      raise exception 'Hệ thống phải còn ít nhất một Super Admin đang hoạt động';
    end if;
  end if;
  return coalesce(new, old);
end;
$$;

drop trigger user_roles_protect_last_super_admin on public.user_roles;
create trigger user_roles_protect_last_super_admin
  before update or delete on public.user_roles
  for each row execute function public.protect_last_super_admin();

create or replace function public.protect_last_active_super_admin_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.is_active and not new.is_active
     and exists (
       select 1 from public.user_roles ur join public.roles r on r.id = ur.role_id
       where ur.user_id = new.id and r.code = 'super_admin')
     and not exists (
       select 1
       from public.user_roles ur
       join public.roles r on r.id = ur.role_id
       join public.profiles p on p.id = ur.user_id
       where r.code = 'super_admin' and p.is_active and p.id <> new.id) then
    raise exception 'Không thể khoá Super Admin đang hoạt động cuối cùng';
  end if;
  return new;
end;
$$;

create trigger profiles_protect_last_super_admin
  before update of is_active on public.profiles
  for each row execute function public.protect_last_active_super_admin_profile();

-- Vai trò hệ thống không đổi mã / bỏ cờ hệ thống được (tránh lách trigger chống xoá)
create or replace function public.protect_system_role_identity()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.is_system and (new.code is distinct from old.code or not new.is_system) then
    raise exception 'Không đổi được mã hoặc cờ hệ thống của vai trò "%"', old.code;
  end if;
  return new;
end;
$$;

create trigger roles_protect_system_identity
  before update on public.roles
  for each row execute function public.protect_system_role_identity();

-- -----------------------------------------------------------------------------
-- 6. Kiểm tra giá trị cài đặt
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
                 'default_deposit_pct', 'default_volumetric_divisor', 'quote_reminder_days') then
    if jsonb_typeof(new.value) <> 'number' then
      raise exception 'Cài đặt "%" phải là số', new.key;
    end if;
    v := (new.value #>> '{}')::numeric;
    if (new.key = 'fx_rate_jpy_vnd' and (v < 1 or v > 1000 or v <> round(v, 4)))
       or (new.key = 'default_markup_pct' and (v < 0 or v > 500))
       or (new.key = 'price_rounding_vnd' and (v < 1 or v <> trunc(v)))
       or (new.key = 'default_packing_per_unit_vnd' and (v < 0 or v <> trunc(v)))
       or (new.key = 'default_deposit_pct' and (v < 0 or v > 100))
       or (new.key = 'default_volumetric_divisor' and (v <= 0 or v <> trunc(v)))
       or (new.key = 'quote_reminder_days' and (v < 0 or v <> trunc(v))) then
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

create trigger app_settings_validate
  before insert or update on public.app_settings
  for each row execute function public.validate_app_setting();
