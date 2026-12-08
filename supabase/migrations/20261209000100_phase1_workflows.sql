-- =============================================================================
-- 20261209000100 · Giai đoạn 1 — quy trình (phần 1/3)
-- Quyền xem tạm thời, hàm tiện ích (bỏ dấu, giá gợi ý, phân bổ), state machine dòng đơn,
-- guard đợt đã đóng sổ. Hợp đồng: docs/contracts/phase1.md §1.1, §1.2.
-- RPC: 20261209000200_phase1_rpc.sql · View: 20261209000300_phase1_views.sql
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1.1 Quyền xem tạm thời cho admin_jp / admin_vn (quyết định 2026-12-08, hợp đồng §0.1).
-- Super Admin bật / tắt lại được trên ma trận vai trò × quyền. Quyền ghi giữ nguyên PLAN §7.3.
-- -----------------------------------------------------------------------------

insert into public.role_permissions (role_id, permission_code)
select r.id, p.code
from public.roles r
cross join (values
  ('finance.view_cost'), ('finance.view_profit'), ('report.revenue'), ('report.profit'),
  ('payment.read'), ('customer.read'), ('order.read'), ('product.read')
) as p(code)
where r.code in ('admin_jp', 'admin_vn')
on conflict do nothing;

-- -----------------------------------------------------------------------------
-- Cột mới: cân tính cước của đợt (do recalculate_batch ghi)
-- -----------------------------------------------------------------------------

alter table public.batches
  add column chargeable_weight_kg numeric(10, 3) check (chargeable_weight_kg >= 0);
comment on column public.batches.chargeable_weight_kg is 'Cân tính cước (kg) theo weight_basis, do recalculate_batch() tính.';

-- -----------------------------------------------------------------------------
-- Tiện ích thuần (immutable)
-- -----------------------------------------------------------------------------

-- Bỏ dấu tiếng Việt + chữ thường. Thay cho extension unaccent (PGlite không có).
create or replace function public.vn_unaccent(p_text text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select pg_catalog.lower(pg_catalog.translate(
    pg_catalog.regexp_replace(coalesce(p_text, ''), '[̀-ͯ]', '', 'g'),
    'àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ'
    || 'ÀÁẠẢÃÂẦẤẬẨẪĂẰẮẶẲẴÈÉẸẺẼÊỀẾỆỂỄÌÍỊỈĨÒÓỌỎÕÔỒỐỘỔỖƠỜỚỢỞỠÙÚỤỦŨƯỪỨỰỬỮỲÝỴỶỸĐ',
    'aaaaaaaaaaaaaaaaaeeeeeeeeeeeiiiiiooooooooooooooooouuuuuuuuuuuyyyyyd'
    || 'aaaaaaaaaaaaaaaaaeeeeeeeeeeeiiiiiooooooooooooooooouuuuuuuuuuuyyyyyd'
  ));
$$;
comment on function public.vn_unaccent(text) is 'Bỏ dấu tiếng Việt và chuyển chữ thường (đ → d), dùng cho tìm kiếm gần đúng.';

create index products_name_unaccent_trgm_idx
  on public.products using gin (public.vn_unaccent(name_vi) extensions.gin_trgm_ops);
create index product_aliases_unaccent_trgm_idx
  on public.product_aliases using gin (public.vn_unaccent(alias) extensions.gin_trgm_ops);

-- Giá gợi ý / đơn vị (PLAN §3.8). PHẢI khớp suggestedPrice() trong src/lib/finance.ts:
--   giá vốn/đv = round(jpy × tỷ giá) (half-up); cước & đóng gói làm tròn về VND nguyên;
--   markup quy về basis point; làm tròn LÊN theo bước làm tròn.
-- Tham số NULL dùng mặc định giống TS: tỷ giá 170, cước 0, đóng gói 10.000, lãi 20%, bước 5.000.
create or replace function public.suggested_unit_price(
  p_unit_cost_jpy numeric,
  p_fx_rate numeric default null,
  p_est_shipping_vnd numeric default null,
  p_est_packing_vnd numeric default null,
  p_markup_pct numeric default null,
  p_rounding_vnd numeric default null
)
returns numeric
language sql
immutable
parallel safe
set search_path = ''
as $$
  with x as (
    select
      round(p_unit_cost_jpy * coalesce(p_fx_rate, 170))
        + round(coalesce(p_est_shipping_vnd, 0))
        + round(coalesce(p_est_packing_vnd, 10000)) as base,
      round(coalesce(p_markup_pct, 20) * 100) as bp,
      coalesce(p_rounding_vnd, 5000) as step
  )
  select case
    when p_unit_cost_jpy is null then null
    else ceil(x.base * (10000 + x.bp) / (10000 * x.step)) * x.step
  end
  from x;
$$;

-- Phân bổ p_total (VND nguyên) theo trọng số, phương pháp phần dư lớn nhất; hoà thì ưu tiên
-- phần tử đứng trước. PHẢI khớp allocateCost() trong src/lib/finance.ts.
-- Trọng số có NULL hoặc tổng trọng số <= 0 → NULL.
create or replace function public.allocate_amounts(p_total numeric, p_weights numeric[])
returns numeric[]
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_n     int := coalesce(cardinality(p_weights), 0);
  v_sum   numeric;
  v_abs   numeric;
  v_sign  int;
  v_parts numeric[];
  v_rem   numeric;
  r       record;
begin
  if p_total is null then
    return null;
  end if;
  if p_total <> trunc(p_total) then
    raise exception 'Số tiền phân bổ phải là số nguyên VND (%)', p_total;
  end if;
  if v_n = 0 then
    return '{}'::numeric[];
  end if;
  if exists (select 1 from unnest(p_weights) w where w is null) then
    return null;
  end if;
  select sum(w) into v_sum from unnest(p_weights) w;
  if not (v_sum > 0) then
    return null;
  end if;

  v_sign := case when p_total < 0 then -1 else 1 end;
  v_abs := abs(p_total);

  select array_agg(floor(v_abs * t.w / v_sum) order by t.i)
  into v_parts
  from unnest(p_weights) with ordinality as t(w, i);

  select v_abs - sum(x) into v_rem from unnest(v_parts) x;

  for r in
    select t.i
    from unnest(p_weights) with ordinality as t(w, i)
    order by (v_abs * t.w / v_sum - floor(v_abs * t.w / v_sum)) desc, t.i
    limit v_rem::bigint
  loop
    v_parts[r.i] := v_parts[r.i] + 1;
  end loop;

  return array(select x * v_sign from unnest(v_parts) with ordinality as t(x, i) order by t.i);
end;
$$;

-- Luật chuyển trạng thái hàng (hợp đồng §1.2). PURCHASED → CONFIRMED chỉ dùng khi huỷ phiếu mua.
create or replace function public.item_status_transition_allowed(p_from text, p_to text)
returns boolean
language sql
immutable
parallel safe
set search_path = ''
as $$
  select case
    when p_from = p_to then true
    when p_to = 'CANCELLED' then p_from in ('WISHLIST', 'CONFIRMED', 'PURCHASED', 'OUT_OF_STOCK', 'PACKED')
    else (p_from, p_to) in (
      ('WISHLIST', 'CONFIRMED'),
      ('CONFIRMED', 'WISHLIST'), ('CONFIRMED', 'PURCHASED'), ('CONFIRMED', 'OUT_OF_STOCK'),
      ('OUT_OF_STOCK', 'CONFIRMED'),
      ('PURCHASED', 'PACKED'), ('PURCHASED', 'OUT_OF_STOCK'), ('PURCHASED', 'CONFIRMED'),
      ('PACKED', 'PURCHASED'), ('PACKED', 'SHIPPED'),
      ('SHIPPED', 'ARRIVED_VN'),
      ('ARRIVED_VN', 'DELIVERED'),
      ('DELIVERED', 'COMPLETED'), ('DELIVERED', 'RETURNED')
    )
  end;
$$;

-- Đơn đã thanh toán đủ? Σ phân bổ (cọc + thanh toán − hoàn tiền, POSTED)
-- ≥ Σ qty × giá các dòng ACCEPTED chưa huỷ / trả.
create or replace function public.order_is_fully_paid(p_order_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    coalesce((
      select sum(case when p.kind = 'refund' then -pa.amount_vnd else pa.amount_vnd end)
      from public.payment_allocations pa
      join public.payments p on p.id = pa.payment_id
      where pa.sales_order_id = p_order_id and p.status = 'POSTED'
    ), 0)
    >=
    coalesce((
      select sum(oi.qty * oi.unit_price_vnd)
      from public.order_items oi
      where oi.sales_order_id = p_order_id
        and oi.price_status = 'ACCEPTED'
        and oi.status not in ('CANCELLED', 'RETURNED')
    ), 0);
$$;

-- Đọc cài đặt dạng chữ (jsonb string → text).
create or replace function public.setting_text(p_key text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select value #>> '{}' from public.app_settings where key = p_key;
$$;

revoke execute on function public.vn_unaccent(text) from public, anon;
revoke execute on function public.suggested_unit_price(numeric, numeric, numeric, numeric, numeric, numeric) from public, anon;
revoke execute on function public.allocate_amounts(numeric, numeric[]) from public, anon;
revoke execute on function public.item_status_transition_allowed(text, text) from public, anon;
revoke execute on function public.order_is_fully_paid(uuid) from public, anon;
revoke execute on function public.setting_text(text) from public, anon;
grant execute on function public.vn_unaccent(text) to authenticated, service_role;
grant execute on function public.suggested_unit_price(numeric, numeric, numeric, numeric, numeric, numeric) to authenticated, service_role;
grant execute on function public.allocate_amounts(numeric, numeric[]) to authenticated, service_role;
grant execute on function public.item_status_transition_allowed(text, text) to authenticated, service_role;
grant execute on function public.order_is_fully_paid(uuid) to authenticated, service_role;
grant execute on function public.setting_text(text) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Lịch sử dòng đơn: ghi kèm ghi chú của bước đổi trạng thái.
-- RPC đặt ghi chú qua biến phiên cục bộ app.status_note (set_config(..., true)).
-- -----------------------------------------------------------------------------

create or replace function public.log_order_item_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid  uuid := (select auth.uid());
  v_note text := nullif(current_setting('app.status_note', true), '');
begin
  if new.status is distinct from old.status then
    insert into public.order_item_history (order_item_id, field, old_value, new_value, changed_by, note)
    values (new.id, 'status', old.status, new.status, v_uid, v_note);
  end if;
  if new.price_status is distinct from old.price_status then
    insert into public.order_item_history (order_item_id, field, old_value, new_value, changed_by, note)
    values (new.id, 'price_status', old.price_status, new.price_status, v_uid,
            case when new.price_status in ('ACCEPTED', 'REJECTED') then new.accept_note end);
  end if;
  if new.unit_price_vnd is distinct from old.unit_price_vnd then
    insert into public.order_item_history (order_item_id, field, old_value, new_value, changed_by)
    values (new.id, 'unit_price_vnd', old.unit_price_vnd::text, new.unit_price_vnd::text, v_uid);
  end if;
  if new.batch_id is distinct from old.batch_id then
    insert into public.order_item_history (order_item_id, field, old_value, new_value, changed_by)
    values (new.id, 'batch_id', old.batch_id::text, new.batch_id::text, v_uid);
  end if;
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- 1.2 Guard dòng đơn: giữ nguyên mọi kiểm tra của 20261208000450 + state machine.
-- -----------------------------------------------------------------------------

create or replace function public.guard_order_item()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid      uuid := (select auth.uid());
  v_carrier  uuid;
  v_tracking text;
  v_bstatus  text;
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

  -- Đợt
  if new.batch_id is distinct from old.batch_id then
    perform public.require_permission('batch.write');
    if old.batch_id is not null
       and exists (select 1 from public.batches b where b.id = old.batch_id and b.status = 'CLOSED') then
      raise exception 'Đợt đã đóng sổ: không gỡ / chuyển dòng ra khỏi đợt được';
    end if;
    if new.batch_id is not null then
      select b.status into v_bstatus from public.batches b where b.id = new.batch_id;
      if v_bstatus in ('CLOSED', 'CANCELLED') then
        raise exception 'Không gán được vào đợt đã đóng sổ / đã huỷ';
      end if;
    end if;
    if old.status in ('SHIPPED', 'ARRIVED_VN', 'DELIVERED', 'COMPLETED', 'RETURNED') then
      raise exception 'Hàng đã gửi đi, không đổi đợt được';
    end if;
  end if;

  -- Trạng thái hàng: luật chuyển + quyền theo trạng thái đích + điều kiện
  if new.status is distinct from old.status then
    if not public.item_status_transition_allowed(old.status, new.status) then
      raise exception 'Không chuyển được trạng thái dòng % từ % sang %', old.line_no, old.status, new.status;
    end if;

    if old.status = 'PURCHASED' and new.status = 'CONFIRMED' then
      -- Chỉ khi phiếu mua của dòng đã bị huỷ (cancel_purchase)
      perform public.require_permission('purchase.write');
      if exists (
        select 1 from public.purchase_items pi
        join public.purchases p on p.id = pi.purchase_id
        where pi.order_item_id = new.id and p.status = 'OPEN') then
        raise exception 'Dòng % còn nằm trong phiếu mua đang mở; hãy huỷ phiếu mua trước', old.line_no;
      end if;
    elsif new.status = 'COMPLETED' then
      -- Trạng thái hệ thống: điều kiện do DB kiểm tra, không cần quyền riêng
      if not public.order_is_fully_paid(new.sales_order_id) then
        raise exception 'Chỉ hoàn tất khi đơn đã được thanh toán đủ';
      end if;
    else
      perform public.require_permission(case new.status
        when 'WISHLIST'     then 'order.update'
        when 'CONFIRMED'    then 'order.update'
        when 'PURCHASED'    then 'status.jp'
        when 'OUT_OF_STOCK' then 'status.jp'
        when 'PACKED'       then 'status.jp'
        when 'SHIPPED'      then 'status.jp'
        when 'ARRIVED_VN'   then 'status.vn'
        when 'DELIVERED'    then 'status.vn'
        when 'CANCELLED'    then 'order.cancel'
        when 'RETURNED'     then 'order.cancel'
      end);
    end if;

    if new.status = 'PURCHASED' and not exists (
      select 1 from public.order_item_costs c
      where c.order_item_id = new.id and c.unit_cost_jpy is not null and c.fx_rate_jpy_vnd is not null) then
      raise exception 'Dòng % chưa có giá vốn JPY và tỷ giá (phiếu mua) nên chưa chuyển Đã mua được', old.line_no;
    end if;

    if new.status = 'PACKED' and new.batch_id is null then
      raise exception 'Dòng % phải được gán vào một đợt trước khi Đóng gói', old.line_no;
    end if;

    if new.status = 'SHIPPED' then
      select b.carrier_id, b.tracking_no into v_carrier, v_tracking
      from public.batches b where b.id = new.batch_id;
      if new.batch_id is null or v_carrier is null or nullif(btrim(v_tracking), '') is null then
        raise exception 'Đợt của dòng % phải có đơn vị vận chuyển và mã vận đơn trước khi chuyển Đã chuyển', old.line_no;
      end if;
    end if;
  end if;

  -- Không bỏ đợt của dòng đã đóng gói
  if new.batch_id is null and new.status = 'PACKED' then
    raise exception 'Dòng Đã đóng gói phải thuộc một đợt; chuyển về Đã mua trước khi gỡ khỏi đợt';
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
      if old.price_status <> 'QUOTED' then
        raise exception 'Chỉ ghi nhận khách đồng ý / từ chối cho dòng Đã báo giá';
      end if;
    end if;
  end if;

  if new.accept_note is distinct from old.accept_note then
    perform public.require_permission('quote.accept');
  end if;

  -- Dấu vết báo giá / đồng ý do hệ thống ghi, không nhận từ client
  if new.price_status = 'QUOTED'
     and (new.price_status is distinct from old.price_status
          or new.unit_price_vnd is distinct from old.unit_price_vnd) then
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

-- -----------------------------------------------------------------------------
-- Guard chi phí dòng đơn: giữ nguyên kiểm tra cũ + chặn sửa chi phí thực tế khi đợt CLOSED.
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
    if exists (
      select 1 from public.order_items oi
      join public.batches b on b.id = oi.batch_id
      where oi.id = new.order_item_id and b.status = 'CLOSED') then
      raise exception 'Đợt đã đóng sổ: không sửa được chi phí thực tế của dòng';
    end if;
  end if;

  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- Guard đợt: đợt CLOSED không sửa / xoá được; đóng sổ cần batch.close.
-- -----------------------------------------------------------------------------

create or replace function public.guard_batch()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  if tg_op = 'DELETE' then
    if old.status = 'CLOSED' then
      raise exception 'Đợt % đã đóng sổ, không xoá được', old.code;
    end if;
    return old;
  end if;
  if old.status = 'CLOSED' then
    raise exception 'Đợt % đã đóng sổ, không sửa được', old.code;
  end if;
  if new.status = 'CLOSED' then
    perform public.require_permission('batch.close');
  end if;
  return new;
end;
$$;

create trigger b_guard before update or delete on public.batches
  for each row execute function public.guard_batch();

-- Thùng & chi phí của đợt đã đóng sổ không thêm / sửa / xoá được.
create or replace function public.guard_batch_child()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old uuid;
  v_new uuid;
begin
  if (select auth.uid()) is null then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  if tg_op in ('UPDATE', 'DELETE') then
    v_old := old.batch_id;
  end if;
  if tg_op in ('INSERT', 'UPDATE') then
    v_new := new.batch_id;
  end if;
  if exists (
    select 1 from public.batches b
    where b.status = 'CLOSED' and (b.id = v_old or b.id = v_new)) then
    raise exception 'Đợt đã đóng sổ: không thêm / sửa / xoá thùng hay chi phí được';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

create trigger b_guard before insert or update or delete on public.batch_parcels
  for each row execute function public.guard_batch_child();
create trigger b_guard before insert or update or delete on public.batch_costs
  for each row execute function public.guard_batch_child();
