-- =============================================================================
-- 20261209000400 · Giai đoạn 1 — gia cố bảo mật / tính đúng đắn (review DB Giai đoạn 1)
--
-- Nguyên tắc: kiểm tra nghiệp vụ nằm ở trigger / RLS của BẢNG, không chỉ trong RPC, vì client
-- gọi PostgREST cập nhật thẳng bảng được. Ngữ cảnh tin cậy (auth.uid() IS NULL) vẫn bỏ qua guard.
--
-- Cờ ghi tin cậy theo giao dịch: app.trusted_write = 'on'
--   * Chỉ RPC trong file này đặt cờ, bằng pg_catalog.set_config(..., true) (cục bộ theo giao dịch),
--     quanh đúng câu lệnh cần ghi cột bị cấm, rồi tắt ngay.
--   * Client KHÔNG tự đặt được cờ: PostgREST chỉ expose function trong schema public
--     (+ graphql_public); pg_catalog.set_config không gọi được qua /rpc, và không RPC nào trong
--     public nhận tên GUC từ client (set_order_items_status chỉ đặt app.status_note cố định).
--     Mỗi request PostgREST là một giao dịch riêng nên cờ không rò sang request khác.
--   * Cờ không thay quyền: guard vẫn kiểm tra quyền (require_permission) của người gọi.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 0. Tiện ích nội bộ
-- -----------------------------------------------------------------------------

create or replace function public._trusted_write()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(current_setting('app.trusted_write', true), '') = 'on';
$$;
comment on function public._trusted_write() is
  'Cờ ghi tin cậy theo giao dịch (app.trusted_write = on), chỉ RPC nội bộ đặt. Dùng trong guard trigger.';

-- Đã thanh toán đủ? (nội bộ, không kiểm quyền; chỉ gọi từ hàm definer / trigger)
-- Σ phân bổ (cọc + thanh toán − hoàn tiền, POSTED) ≥ Σ qty × giá các dòng ACCEPTED chưa huỷ / trả.
create or replace function public._order_is_fully_paid(p_order_id uuid)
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

-- Bản public: lộ thông tin thanh toán nên cần payment.read (ngữ cảnh tin cậy bỏ qua).
create or replace function public.order_is_fully_paid(p_order_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is not null then
    perform public.require_permission('payment.read');
  end if;
  return public._order_is_fully_paid(p_order_id);
end;
$$;

revoke execute on function public._trusted_write() from public, anon, authenticated;
revoke execute on function public._order_is_fully_paid(uuid) from public, anon, authenticated;
grant execute on function public._trusted_write() to service_role;
grant execute on function public._order_is_fully_paid(uuid) to service_role;

-- -----------------------------------------------------------------------------
-- I8. Phân bổ phần dư lớn nhất bằng số nguyên chính xác.
-- QUY TẮC (allocateCost() trong src/lib/finance.ts PHẢI làm y hệt):
--   * Trọng số là số nguyên ≥ 0. Nơi gọi quy đổi: by_weight = weight_g × qty × 100,
--     by_qty = qty × 100 (qty có 2 chữ số thập phân → nhân 100 thành số nguyên).
--   * A = |tổng| (VND nguyên), W = Σ trọng số. Phần sàn_i = floor(A × w_i / W) (chia nguyên),
--     phần dư_i = (A × w_i) mod W (số nguyên, so sánh chính xác, không dùng số thực).
--   * Còn thiếu R = A − Σ phần sàn: cộng 1 cho R phần tử có phần dư_i lớn nhất;
--     hoà thì phần tử đứng trước (chỉ số nhỏ hơn) được ưu tiên.
--   * Tổng âm: phân bổ trên |tổng| rồi đổi dấu. Trọng số NULL hoặc W ≤ 0 → NULL.
--   * Trọng số lẻ / âm → lỗi.
-- -----------------------------------------------------------------------------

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
  if exists (select 1 from unnest(p_weights) w where w < 0 or w <> trunc(w)) then
    raise exception 'Trọng số phân bổ phải là số nguyên ≥ 0';
  end if;
  select sum(w) into v_sum from unnest(p_weights) w;
  if not (v_sum > 0) then
    return null;
  end if;

  v_sign := case when p_total < 0 then -1 else 1 end;
  v_abs := abs(p_total);

  select array_agg(pg_catalog.div(v_abs * t.w, v_sum) order by t.i)
  into v_parts
  from unnest(p_weights) with ordinality as t(w, i);

  select v_abs - sum(x) into v_rem from unnest(v_parts) x;

  for r in
    select t.i
    from unnest(p_weights) with ordinality as t(w, i)
    order by pg_catalog.mod(v_abs * t.w, v_sum) desc, t.i
    limit v_rem::bigint
  loop
    v_parts[r.i] := v_parts[r.i] + 1;
  end loop;

  return array(select x * v_sign from unnest(v_parts) with ordinality as t(x, i) order by t.i);
end;
$$;

-- -----------------------------------------------------------------------------
-- I1. Lịch sử dòng đơn: thêm qty, variant_id, sales_order_id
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
  if new.qty is distinct from old.qty then
    insert into public.order_item_history (order_item_id, field, old_value, new_value, changed_by)
    values (new.id, 'qty', old.qty::text, new.qty::text, v_uid);
  end if;
  if new.variant_id is distinct from old.variant_id then
    insert into public.order_item_history (order_item_id, field, old_value, new_value, changed_by)
    values (new.id, 'variant_id', old.variant_id::text, new.variant_id::text, v_uid);
  end if;
  if new.sales_order_id is distinct from old.sales_order_id then
    insert into public.order_item_history (order_item_id, field, old_value, new_value, changed_by)
    values (new.id, 'sales_order_id', old.sales_order_id::text, new.sales_order_id::text, v_uid);
  end if;
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- I1 / I2 / I4 / I5. Guard dòng đơn
-- -----------------------------------------------------------------------------

create or replace function public.guard_order_item()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid      uuid := (select auth.uid());
  v_trusted  boolean := public._trusted_write();
  v_carrier  uuid;
  v_tracking text;
  v_bstatus  text;
  v_ostatus  text;
  v_new_tx   boolean;
  v_closed   boolean;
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
    -- I5: đơn phải đang mở; tạo đơn mới (đơn sinh trong chính giao dịch này) cần order.create,
    -- thêm dòng vào đơn có sẵn cần order.update.
    select so.status,
           so.xmin::text::bigint = (pg_catalog.txid_current() % 4294967296)
    into v_ostatus, v_new_tx
    from public.sales_orders so where so.id = new.sales_order_id;
    if not found then
      raise exception 'Không tìm thấy đơn hàng';
    end if;
    if v_ostatus <> 'OPEN' then
      raise exception 'Đơn đã hoàn tất / đã huỷ, không thêm dòng được';
    end if;
    if v_new_tx then
      perform public.require_any_permission(array['order.create', 'order.update']);
    else
      perform public.require_permission('order.update');
    end if;
    return new;
  end if;

  v_closed := exists (
    select 1 from public.batches b
    where b.id in (old.batch_id, new.batch_id) and b.status = 'CLOSED');

  -- Nội dung dòng
  if new.sales_order_id is distinct from old.sales_order_id
     or new.line_no is distinct from old.line_no
     or new.requested_text is distinct from old.requested_text
     or new.variant_id is distinct from old.variant_id
     or new.qty is distinct from old.qty
     or new.note is distinct from old.note then
    perform public.require_permission('order.update');
  end if;

  -- I1: SL / sản phẩm / đơn chỉ đổi được trước khi mua
  if (new.sales_order_id is distinct from old.sales_order_id
      or new.variant_id is distinct from old.variant_id
      or new.qty is distinct from old.qty)
     and old.status not in ('WISHLIST', 'CONFIRMED', 'OUT_OF_STOCK') then
    raise exception 'Dòng % đã mua / đã xử lý (%): không đổi được sản phẩm, số lượng hay đơn hàng',
      old.line_no, old.status;
  end if;
  if new.sales_order_id is distinct from old.sales_order_id
     and not exists (select 1 from public.sales_orders so where so.id = new.sales_order_id and so.status = 'OPEN') then
    raise exception 'Chỉ chuyển dòng sang đơn đang mở';
  end if;

  -- I1: dòng thuộc đợt đã đóng sổ: không đổi giá, trạng thái giá, số lượng
  if v_closed
     and (new.unit_price_vnd is distinct from old.unit_price_vnd
          or new.price_status is distinct from old.price_status
          or new.qty is distinct from old.qty) then
    raise exception 'Dòng % thuộc đợt đã đóng sổ: không đổi được giá, trạng thái giá hay số lượng', old.line_no;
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

  -- Trạng thái hàng
  if new.status is distinct from old.status then
    if old.status = 'COMPLETED' and new.status = 'DELIVERED' then
      -- I4: chỉ hệ thống (refresh_order_status) mở lại khi đơn không còn thanh toán đủ
      if not v_trusted or public._order_is_fully_paid(new.sales_order_id) then
        raise exception 'Dòng % đã hoàn tất; chỉ hệ thống mở lại khi đơn không còn thanh toán đủ', old.line_no;
      end if;
    else
      if not public.item_status_transition_allowed(old.status, new.status) then
        raise exception 'Không chuyển được trạng thái dòng % từ % sang %', old.line_no, old.status, new.status;
      end if;

      if old.status = 'PURCHASED' and new.status = 'CONFIRMED' then
        perform public.require_permission('purchase.write');
        if exists (
          select 1 from public.purchase_items pi
          join public.purchases p on p.id = pi.purchase_id
          where pi.order_item_id = new.id and p.status = 'OPEN') then
          raise exception 'Dòng % còn nằm trong phiếu mua đang mở; hãy huỷ phiếu mua trước', old.line_no;
        end if;
      elsif new.status = 'COMPLETED' then
        if not public._order_is_fully_paid(new.sales_order_id) then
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
    end if;

    if new.status = 'PURCHASED' then
      if not exists (
        select 1 from public.order_item_costs c
        where c.order_item_id = new.id and c.unit_cost_jpy is not null and c.fx_rate_jpy_vnd is not null) then
        raise exception 'Dòng % chưa có giá vốn JPY và tỷ giá (phiếu mua) nên chưa chuyển Đã mua được', old.line_no;
      end if;
      -- I2: phải có dòng phiếu mua thuộc phiếu đang mở
      if not exists (
        select 1 from public.purchase_items pi
        join public.purchases p on p.id = pi.purchase_id
        where pi.order_item_id = new.id and p.status = 'OPEN') then
        raise exception 'Dòng % chưa nằm trong phiếu mua đang mở nên chưa chuyển Đã mua được', old.line_no;
      end if;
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
    -- I1: thống nhất với quote_order_items: giá đã được khách đồng ý thì khoá
    if old.price_status = 'ACCEPTED' then
      raise exception 'Dòng % khách đã đồng ý giá, không báo giá lại / đổi trạng thái giá được', old.line_no;
    end if;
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

  -- Dấu vết báo giá / đồng ý do hệ thống ghi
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
-- C1. Guard chi phí dòng đơn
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

  if not v_is_insert and new.order_item_id is distinct from old.order_item_id then
    raise exception 'Không đổi được dòng đơn của bản ghi chi phí';
  end if;

  v_closed := exists (
    select 1 from public.order_items oi
    join public.batches b on b.id = oi.batch_id
    where oi.id = new.order_item_id and b.status = 'CLOSED');

  -- Snapshot giá vốn: chỉ create_purchase / cancel_purchase (cờ ghi tin cậy) ghi được
  if (v_is_insert and (new.unit_cost_jpy is not null or new.fx_rate_jpy_vnd is not null
                       or new.purchase_date is not null or new.vendor_id is not null))
     or (not v_is_insert and (new.unit_cost_jpy is distinct from old.unit_cost_jpy
                              or new.fx_rate_jpy_vnd is distinct from old.fx_rate_jpy_vnd
                              or new.purchase_date is distinct from old.purchase_date
                              or new.vendor_id is distinct from old.vendor_id)) then
    if not public._trusted_write() then
      raise exception using errcode = '42501',
        message = 'Giá vốn, tỷ giá, ngày mua, người bán chỉ ghi qua phiếu mua (tạo / huỷ phiếu mua)';
    end if;
    perform public.require_permission('purchase.write');
    if v_closed then
      raise exception 'Đợt đã đóng sổ: không sửa được giá vốn của dòng';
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
-- I3 + C1. Phiếu mua & dòng phiếu mua
-- -----------------------------------------------------------------------------

-- Trạng thái / người bán / ngày mua của phiếu chỉ RPC đổi (snapshot đã ghi xuống dòng đơn).
create or replace function public.guard_purchase_snapshot()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null or public._trusted_write() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.status <> 'OPEN' then
      raise exception 'Phiếu mua mới phải ở trạng thái OPEN';
    end if;
    return new;
  end if;
  if new.status is distinct from old.status then
    raise exception 'Trạng thái phiếu mua chỉ đổi qua Huỷ phiếu mua';
  end if;
  if new.vendor_id is distinct from old.vendor_id or new.purchase_date is distinct from old.purchase_date then
    raise exception 'Không sửa được người bán / ngày mua đã ghi xuống dòng đơn';
  end if;
  return new;
end;
$$;

create trigger b_guard_snapshot before insert or update on public.purchases
  for each row execute function public.guard_purchase_snapshot();

-- Dòng phiếu mua chỉ create_purchase tạo; không sửa / xoá.
create or replace function public.guard_purchase_item()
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
    raise exception 'Không xoá được dòng phiếu mua; hãy huỷ phiếu mua';
  end if;
  if not public._trusted_write() then
    raise exception using errcode = '42501', message = 'Dòng phiếu mua chỉ tạo qua Tạo phiếu mua';
  end if;
  if tg_op = 'UPDATE' then
    raise exception 'Không sửa được dòng phiếu mua';
  end if;
  return new;
end;
$$;

create trigger b_guard before insert or update or delete on public.purchase_items
  for each row execute function public.guard_purchase_item();

drop policy purchase_items_write on public.purchase_items;
create policy purchase_items_insert on public.purchase_items
  for insert to authenticated with check ((select public.has_permission('purchase.write')));

-- -----------------------------------------------------------------------------
-- I3 + nit. Đợt: không xoá (dùng CANCELLED); guard cả INSERT; cột tính toán chỉ RPC ghi.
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
    raise exception 'Không xoá được đợt %; hãy chuyển sang Đã huỷ', old.code;
  end if;

  if tg_op = 'INSERT' then
    if new.status <> 'COLLECTING' then
      perform public.require_permission('batch.close');
    end if;
    if (new.fx_rate_jpy_vnd is not null or new.chargeable_weight_kg is not null
        or new.shipping_calculated_vnd is not null)
       and not public._trusted_write() then
      raise exception 'Tỷ giá / cân tính cước / cước tính ra của đợt do hệ thống tính (Tính lại đợt)';
    end if;
    return new;
  end if;

  if old.status = 'CLOSED' then
    raise exception 'Đợt % đã đóng sổ, không sửa được', old.code;
  end if;
  if new.status = 'CLOSED' then
    perform public.require_permission('batch.close');
  end if;
  if (new.fx_rate_jpy_vnd is distinct from old.fx_rate_jpy_vnd
      or new.chargeable_weight_kg is distinct from old.chargeable_weight_kg
      or new.shipping_calculated_vnd is distinct from old.shipping_calculated_vnd)
     and not public._trusted_write() then
    raise exception 'Tỷ giá / cân tính cước / cước tính ra của đợt do hệ thống tính (Tính lại đợt)';
  end if;
  return new;
end;
$$;

drop trigger b_guard on public.batches;
create trigger b_guard before insert or update or delete on public.batches
  for each row execute function public.guard_batch();

drop policy batches_write on public.batches;
create policy batches_insert on public.batches
  for insert to authenticated with check ((select public.has_permission('batch.write')));
create policy batches_update on public.batches
  for update to authenticated
  using ((select public.has_permission('batch.write')))
  with check ((select public.has_permission('batch.write')));

-- -----------------------------------------------------------------------------
-- Đơn hàng (header): trạng thái tổng do hệ thống suy ra; client chỉ huỷ đơn đã hết dòng hoạt động.
-- -----------------------------------------------------------------------------

create or replace function public.guard_sales_order()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.status <> 'OPEN' then
      raise exception 'Đơn mới phải ở trạng thái OPEN';
    end if;
  else
    if new.status is distinct from old.status and not public._trusted_write() then
      if not (old.status = 'OPEN' and new.status = 'CANCELLED') then
        raise exception 'Trạng thái đơn do hệ thống suy ra từ các dòng; chỉ huỷ được đơn đang mở';
      end if;
      perform public.require_permission('order.cancel');
      if exists (
        select 1 from public.order_items oi
        where oi.sales_order_id = new.id and oi.status not in ('CANCELLED', 'RETURNED')) then
        raise exception 'Đơn còn dòng chưa huỷ; hãy huỷ các dòng trước';
      end if;
    end if;
    if new.customer_id is distinct from old.customer_id
       and exists (select 1 from public.payment_allocations pa where pa.sales_order_id = new.id) then
      raise exception 'Đơn đã có thanh toán, không đổi khách hàng được';
    end if;
  end if;

  if new.address_id is not null
     and (tg_op = 'INSERT' or new.address_id is distinct from old.address_id
          or new.customer_id is distinct from old.customer_id)
     and not exists (
       select 1 from public.customer_addresses a
       where a.id = new.address_id and a.customer_id = new.customer_id) then
    raise exception 'Địa chỉ nhận không thuộc khách hàng của đơn';
  end if;
  return new;
end;
$$;

create trigger b_guard before insert or update on public.sales_orders
  for each row execute function public.guard_sales_order();

-- -----------------------------------------------------------------------------
-- C2. Thanh toán & phân bổ
-- -----------------------------------------------------------------------------

create or replace function public.guard_payment()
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
    if new.status <> 'POSTED' then
      raise exception 'Khoản thanh toán mới phải ở trạng thái POSTED';
    end if;
    new.created_by := v_uid;
    new.created_at := now();
    return new;
  end if;

  if old.status = 'CANCELLED' then
    raise exception 'Khoản thanh toán đã huỷ, không sửa được';
  end if;
  if new.status is distinct from old.status and not (old.status = 'POSTED' and new.status = 'CANCELLED') then
    raise exception 'Chỉ chuyển được khoản thanh toán từ POSTED sang CANCELLED';
  end if;
  if new.amount_vnd is distinct from old.amount_vnd
     or new.customer_id is distinct from old.customer_id
     or new.kind is distinct from old.kind
     or new.created_by is distinct from old.created_by
     or new.created_at is distinct from old.created_at then
    raise exception 'Không sửa được số tiền / khách hàng / loại của khoản thanh toán; hãy huỷ và ghi lại';
  end if;
  return new;
end;
$$;

create trigger b_guard before insert or update on public.payments
  for each row execute function public.guard_payment();

-- Phân bổ: cùng khách với thanh toán, Σ ≤ số tiền, thanh toán đang POSTED (luôn kiểm tra);
-- không sửa / xoá (trừ ngữ cảnh tin cậy).
create or replace function public.guard_payment_allocation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := (select auth.uid());
  v_pcust   uuid;
  v_amount  numeric;
  v_pstatus text;
  v_ocust   uuid;
  v_used    numeric;
begin
  if tg_op = 'DELETE' then
    if v_uid is not null then
      raise exception 'Không xoá được phân bổ thanh toán; hãy huỷ khoản thanh toán';
    end if;
    return old;
  end if;
  if tg_op = 'UPDATE' and v_uid is not null then
    raise exception 'Không sửa được phân bổ thanh toán; hãy huỷ khoản thanh toán và ghi lại';
  end if;

  select p.customer_id, p.amount_vnd, p.status into v_pcust, v_amount, v_pstatus
  from public.payments p where p.id = new.payment_id
  for update;
  if not found then
    raise exception 'Không tìm thấy khoản thanh toán';
  end if;
  if v_pstatus <> 'POSTED' then
    raise exception 'Chỉ phân bổ khoản thanh toán đang hiệu lực (POSTED)';
  end if;
  select so.customer_id into v_ocust from public.sales_orders so where so.id = new.sales_order_id;
  if not found then
    raise exception 'Không tìm thấy đơn hàng';
  end if;
  if v_ocust <> v_pcust then
    raise exception 'Đơn hàng không thuộc khách của khoản thanh toán';
  end if;

  select coalesce(sum(pa.amount_vnd), 0) into v_used
  from public.payment_allocations pa
  where pa.payment_id = new.payment_id
    and not (tg_op = 'UPDATE' and pa.sales_order_id = old.sales_order_id and pa.payment_id = old.payment_id);
  if v_used + new.amount_vnd > v_amount then
    raise exception 'Tổng phân bổ (%) vượt số tiền thanh toán (%)', v_used + new.amount_vnd, v_amount;
  end if;
  return new;
end;
$$;

create trigger b_guard before insert or update or delete on public.payment_allocations
  for each row execute function public.guard_payment_allocation();

drop policy payment_allocations_write on public.payment_allocations;
create policy payment_allocations_insert on public.payment_allocations
  for insert to authenticated with check ((select public.has_permission('payment.write')));

-- -----------------------------------------------------------------------------
-- I4 + nit. Trạng thái tổng của đơn
-- Mọi dòng chưa huỷ / trả đã DELIVERED/COMPLETED và thanh toán đủ → dòng + đơn COMPLETED.
-- Không còn thanh toán đủ (huỷ thanh toán, hoàn tiền) → dòng COMPLETED về DELIVERED, đơn OPEN.
-- Không còn dòng hoạt động (mọi dòng CANCELLED / RETURNED) → đơn CANCELLED.
-- Đơn chưa có dòng giữ nguyên.
-- -----------------------------------------------------------------------------

create or replace function public._refresh_order_status(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cur       text;
  v_total     int;
  v_active    int;
  v_delivered int;
  v_completed int;
  v_paid      boolean;
  v_new       text;
begin
  select so.status into v_cur from public.sales_orders so where so.id = p_order_id for update;
  if not found then
    raise exception 'Không tìm thấy đơn hàng';
  end if;

  select count(*),
         count(*) filter (where oi.status not in ('CANCELLED', 'RETURNED')),
         count(*) filter (where oi.status in ('DELIVERED', 'COMPLETED'))
  into v_total, v_active, v_delivered
  from public.order_items oi where oi.sales_order_id = p_order_id;
  v_paid := public._order_is_fully_paid(p_order_id);

  perform pg_catalog.set_config('app.trusted_write', 'on', true);
  if v_active > 0 and v_delivered = v_active and v_paid then
    update public.order_items set status = 'COMPLETED'
    where sales_order_id = p_order_id and status = 'DELIVERED';
  elsif not v_paid then
    update public.order_items set status = 'DELIVERED'
    where sales_order_id = p_order_id and status = 'COMPLETED';
  end if;

  select count(*) filter (where oi.status = 'COMPLETED') into v_completed
  from public.order_items oi where oi.sales_order_id = p_order_id;

  v_new := case
    when v_total = 0 then v_cur
    when v_active = 0 then 'CANCELLED'
    when v_completed = v_active then 'COMPLETED'
    else 'OPEN'
  end;

  if v_new is distinct from v_cur then
    update public.sales_orders set status = v_new where id = p_order_id;
  end if;
  perform pg_catalog.set_config('app.trusted_write', 'off', true);
end;
$$;

create or replace function public.refresh_order_status(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is not null then
    perform public.require_permission('order.read');
  end if;
  perform public._refresh_order_status(p_order_id);
end;
$$;

revoke execute on function public._refresh_order_status(uuid) from public, anon, authenticated;
grant execute on function public._refresh_order_status(uuid) to service_role;

-- Thanh toán đổi trạng thái / phân bổ mới → cập nhật trạng thái đơn (kể cả khi client sửa thẳng bảng).
create or replace function public.refresh_orders_after_payment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order uuid;
begin
  if tg_table_name = 'payment_allocations' then
    perform public._refresh_order_status(new.sales_order_id);
  elsif new.status is distinct from old.status then
    for v_order in
      select pa.sales_order_id from public.payment_allocations pa where pa.payment_id = new.id
    loop
      perform public._refresh_order_status(v_order);
    end loop;
  end if;
  return null;
end;
$$;

create trigger z_refresh_orders after update on public.payments
  for each row execute function public.refresh_orders_after_payment();
create trigger z_refresh_orders after insert on public.payment_allocations
  for each row execute function public.refresh_orders_after_payment();

-- -----------------------------------------------------------------------------
-- I5. Thêm dòng: kiểm tra đơn đang mở (guard trigger cũng kiểm tra + quyền đúng)
-- -----------------------------------------------------------------------------

create or replace function public._insert_order_items(p_order_id uuid, p_items jsonb)
returns int
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_item    jsonb;
  v_idx     bigint;
  v_line    int;
  v_text    text;
  v_variant uuid;
  v_qty     numeric;
  v_status  text;
  v_count   int := 0;
begin
  perform public.require_any_permission(array['order.create', 'order.update']);
  if p_items is null then
    return 0;
  end if;
  if jsonb_typeof(p_items) <> 'array' then
    raise exception 'Danh sách dòng phải là mảng JSON';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('sales_order:' || p_order_id::text));
  select so.status into v_status from public.sales_orders so where so.id = p_order_id;
  if not found then
    raise exception 'Không tìm thấy đơn hàng';
  end if;
  if v_status <> 'OPEN' then
    raise exception 'Đơn đã hoàn tất / đã huỷ, không thêm dòng được';
  end if;
  select coalesce(max(oi.line_no), 0) into v_line
  from public.order_items oi where oi.sales_order_id = p_order_id;

  for v_item, v_idx in
    select t.e, t.i from jsonb_array_elements(p_items) with ordinality as t(e, i)
  loop
    if jsonb_typeof(v_item) <> 'object' then
      raise exception 'Dòng %: dữ liệu không hợp lệ', v_idx;
    end if;
    v_variant := nullif(btrim(v_item ->> 'variant_id'), '')::uuid;
    v_qty := coalesce(nullif(btrim(v_item ->> 'qty'), '')::numeric, 1);
    if v_qty <= 0 then
      raise exception 'Dòng %: số lượng phải lớn hơn 0', v_idx;
    end if;
    v_text := nullif(btrim(v_item ->> 'requested_text'), '');

    if v_variant is not null then
      select coalesce(v_text, p.name_vi || case when v.label <> 'Mặc định' then ' ' || v.label else '' end)
      into v_text
      from public.product_variants v
      join public.products p on p.id = v.product_id
      where v.id = v_variant and v.is_active;
      if not found then
        raise exception 'Dòng %: không tìm thấy sản phẩm / biến thể đang bán', v_idx;
      end if;
    end if;
    if v_text is null then
      raise exception 'Dòng %: thiếu nội dung khách đặt', v_idx;
    end if;

    v_line := v_line + 1;
    insert into public.order_items (
      sales_order_id, line_no, requested_text, variant_id, qty, status, needs_review, review_reason, note)
    values (
      p_order_id, v_line, v_text, v_variant, v_qty,
      case when v_variant is null then 'WISHLIST' else 'CONFIRMED' end,
      v_variant is null,
      case when v_variant is null then 'Chưa khớp sản phẩm' end,
      nullif(btrim(v_item ->> 'note'), ''));
    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;

-- -----------------------------------------------------------------------------
-- I7 + C1. Phiếu mua
-- -----------------------------------------------------------------------------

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
           coalesce(cu.markup_pct, p.markup_pct, v_def_mk)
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

    perform pg_catalog.set_config('app.trusted_write', 'on', true);
    insert into public.purchase_items (purchase_id, order_item_id, variant_id, qty, unit_cost_jpy)
    values (v_id, v_oi_id, v_variant, v_qty, v_cost);

    insert into public.order_item_costs as c (
      order_item_id, unit_cost_jpy, fx_rate_jpy_vnd, purchase_date, vendor_id,
      est_unit_shipping_vnd, est_unit_packing_vnd, markup_pct, suggested_unit_price_vnd)
    values (
      v_oi_id, v_cost, v_fx, v_date, p_vendor_id,
      v_ship, v_pack, v_markup,
      public.suggested_unit_price(v_cost, v_fx, v_ship, v_pack, v_markup, v_round))
    on conflict (order_item_id) do update set
      unit_cost_jpy            = excluded.unit_cost_jpy,
      fx_rate_jpy_vnd          = excluded.fx_rate_jpy_vnd,
      purchase_date            = excluded.purchase_date,
      vendor_id                = excluded.vendor_id,
      est_unit_shipping_vnd    = excluded.est_unit_shipping_vnd,
      est_unit_packing_vnd     = excluded.est_unit_packing_vnd,
      markup_pct               = excluded.markup_pct,
      suggested_unit_price_vnd = excluded.suggested_unit_price_vnd;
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

-- Nit: không huỷ phiếu khi có dòng đã đóng gói trở đi.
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
      set unit_cost_jpy = null, fx_rate_jpy_vnd = null, purchase_date = null, vendor_id = null,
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
-- Nit + I8. Tính lại đợt
-- Trọng số nguyên: by_weight = weight_g × qty × 100; by_qty = qty × 100.
-- manual: cước + đóng gói của dòng nhập tay (shipping_override) giữ nguyên, phần còn lại chia theo
-- cân cho các dòng khác; hải quan + chi phí khác (unit_other_vnd) chia theo cân cho MỌI dòng,
-- kể cả dòng nhập tay (set_item_actual_costs không nhập được chi phí khác).
-- -----------------------------------------------------------------------------

create or replace function public.recalculate_batch(p_batch_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  b             public.batches%rowtype;
  v_parcels     int;
  v_actual      numeric;
  v_vol         numeric;
  v_no_dims     int;
  v_charge      numeric;
  v_fee         numeric;
  v_fx          numeric;
  v_calc        numeric;
  v_ship_pool   numeric;
  v_pack_pool   numeric;
  v_other_pool  numeric;
  v_manual      boolean;
  v_ids         uuid[];
  v_qtys        numeric[];
  v_weights     numeric[];
  v_ovr         boolean[];
  v_labels      text[];
  v_w_main      numeric[];
  v_n_main      int;
  v_missing     text;
  v_alloc_ship  numeric[];
  v_alloc_pack  numeric[];
  v_alloc_other numeric[];
  v_n           int;
begin
  perform public.require_permission('batch.write');
  select * into b from public.batches where id = p_batch_id for update;
  if not found then
    raise exception 'Không tìm thấy đợt';
  end if;
  if b.status = 'CLOSED' then
    raise exception 'Đợt % đã đóng sổ, không tính lại được', b.code;
  end if;
  if b.status = 'CANCELLED' then
    raise exception 'Đợt % đã huỷ', b.code;
  end if;
  v_manual := b.allocation_method = 'manual';

  -- 1. Cân tính cước & cước tính ra (chỉ để tham khảo)
  select count(*),
         coalesce(sum(p.weight_kg), 0),
         coalesce(sum(coalesce(p.length_cm, 0) * coalesce(p.width_cm, 0) * coalesce(p.height_cm, 0)), 0)
           / b.volumetric_divisor,
         count(*) filter (where p.length_cm is null or p.width_cm is null or p.height_cm is null)
  into v_parcels, v_actual, v_vol, v_no_dims
  from public.batch_parcels p where p.batch_id = p_batch_id;

  if v_parcels > 0 then
    if b.weight_basis in ('volumetric', 'max') and v_no_dims > 0 then
      raise exception 'Đợt % tính cân theo thể tích: còn % thùng thiếu kích thước', b.code, v_no_dims;
    end if;
    v_charge := case b.weight_basis
      when 'actual' then v_actual
      when 'volumetric' then v_vol
      else greatest(v_actual, v_vol)
    end;
  end if;

  if v_charge is not null and b.rate_per_kg is not null then
    v_fee := round(v_charge * b.rate_per_kg);
    if b.min_fee is not null then
      v_fee := greatest(v_fee, b.min_fee);
    end if;
    if b.rate_currency = 'JPY' then
      v_fx := coalesce(b.fx_rate_jpy_vnd, public.current_fx_rate());
      v_calc := round(v_fee * v_fx);
    else
      v_calc := round(v_fee);
    end if;
  end if;

  perform pg_catalog.set_config('app.trusted_write', 'on', true);
  update public.batches
  set chargeable_weight_kg = round(v_charge, 3),
      shipping_calculated_vnd = v_calc,
      fx_rate_jpy_vnd = coalesce(v_fx, fx_rate_jpy_vnd)
  where id = p_batch_id;
  get diagnostics v_n = row_count;
  perform pg_catalog.set_config('app.trusted_write', 'off', true);
  if v_n <> 1 then
    raise exception using errcode = '42501', message = 'Bạn không có quyền sửa đợt này';
  end if;

  -- 2. Tổng chi phí cần phân bổ
  v_ship_pool := b.shipping_actual_vnd;
  select coalesce(sum(c.amount_vnd) filter (where c.type = 'packing'), 0),
         coalesce(sum(c.amount_vnd) filter (where c.type in ('customs', 'other')), 0)
  into v_pack_pool, v_other_pool
  from public.batch_costs c where c.batch_id = p_batch_id;

  if v_manual then
    select v_ship_pool - coalesce(sum(oi.qty * coalesce(c.unit_shipping_vnd, 0)), 0),
           v_pack_pool - coalesce(sum(oi.qty * coalesce(c.unit_packing_vnd, 0)), 0)
    into v_ship_pool, v_pack_pool
    from public.order_items oi
    join public.order_item_costs c on c.order_item_id = oi.id
    where oi.batch_id = p_batch_id and oi.status <> 'CANCELLED' and c.shipping_override;
    if v_ship_pool < 0 or v_pack_pool < 0 then
      raise exception 'Tổng chi phí nhập tay vượt tổng chi phí của đợt %', b.code;
    end if;
  end if;

  -- 3. Mọi dòng tham gia (trừ CANCELLED), thứ tự cố định (so_number, line_no)
  select coalesce(array_agg(oi.id order by so.so_number, oi.line_no), '{}'),
         coalesce(array_agg(oi.qty order by so.so_number, oi.line_no), '{}'),
         coalesce(array_agg(
           case when b.allocation_method = 'by_qty' then oi.qty * 100 else oi.qty * pv.weight_g * 100 end
           order by so.so_number, oi.line_no), '{}'),
         coalesce(array_agg(v_manual and coalesce(c.shipping_override, false) order by so.so_number, oi.line_no), '{}'),
         coalesce(array_agg(so.so_number || ' dòng ' || oi.line_no order by so.so_number, oi.line_no), '{}')
  into v_ids, v_qtys, v_weights, v_ovr, v_labels
  from public.order_items oi
  join public.sales_orders so on so.id = oi.sales_order_id
  left join public.product_variants pv on pv.id = oi.variant_id
  left join public.order_item_costs c on c.order_item_id = oi.id
  where oi.batch_id = p_batch_id
    and oi.status <> 'CANCELLED';

  if cardinality(v_ids) = 0 then
    return;
  end if;

  -- Trọng số cho cước + đóng gói: dòng nhập tay = 0 (không nhận thêm phần nào)
  v_w_main := array(
    select case when v_ovr[k] then 0 else v_weights[k] end
    from generate_subscripts(v_ids, 1) k order by k);
  select count(*) into v_n_main from generate_subscripts(v_ids, 1) k where not v_ovr[k];

  if b.allocation_method <> 'by_qty' then
    select string_agg(v_labels[k], ', ' order by k) into v_missing
    from generate_subscripts(v_ids, 1) k
    where v_weights[k] is null
      and ((not v_ovr[k] and (coalesce(v_ship_pool, 0) > 0 or v_pack_pool > 0)) or v_other_pool > 0);
    if v_missing is not null then
      raise exception 'Không phân bổ theo khối lượng được: thiếu cân nặng sản phẩm ở %', v_missing;
    end if;
  end if;

  if v_n_main > 0 then
    v_alloc_ship := case
      when v_ship_pool is null then null
      when v_ship_pool = 0 then array_fill(0::numeric, array[cardinality(v_ids)])
      else public.allocate_amounts(v_ship_pool, v_w_main)
    end;
    v_alloc_pack := case
      when v_pack_pool = 0 then array_fill(0::numeric, array[cardinality(v_ids)])
      else public.allocate_amounts(v_pack_pool, v_w_main)
    end;
    if (v_ship_pool > 0 and v_alloc_ship is null) or v_alloc_pack is null then
      raise exception 'Không phân bổ được: tổng trọng số của đợt % bằng 0', b.code;
    end if;
  end if;
  v_alloc_other := case
    when v_other_pool = 0 then array_fill(0::numeric, array[cardinality(v_ids)])
    else public.allocate_amounts(v_other_pool, v_weights)
  end;
  if v_alloc_other is null then
    raise exception 'Không phân bổ được: tổng trọng số của đợt % bằng 0', b.code;
  end if;

  -- 4. Ghi đơn giá / đv = round(phần của dòng / qty)
  for i in 1 .. cardinality(v_ids) loop
    if v_ovr[i] then
      update public.order_item_costs
      set unit_other_vnd = round(v_alloc_other[i] / v_qtys[i])
      where order_item_id = v_ids[i];
    else
      insert into public.order_item_costs as c (
        order_item_id, unit_shipping_vnd, unit_packing_vnd, unit_other_vnd, shipping_override)
      values (
        v_ids[i],
        round(v_alloc_ship[i] / v_qtys[i]),
        round(v_alloc_pack[i] / v_qtys[i]),
        round(v_alloc_other[i] / v_qtys[i]),
        false)
      on conflict (order_item_id) do update set
        unit_shipping_vnd = excluded.unit_shipping_vnd,
        unit_packing_vnd  = excluded.unit_packing_vnd,
        unit_other_vnd    = excluded.unit_other_vnd,
        shipping_override = false;
    end if;
  end loop;
end;
$$;

-- -----------------------------------------------------------------------------
-- I6 (một phần). Tổng chi phí suy ra lợi nhuận → NULL khi thiếu finance.view_profit.
-- Giữ nguyên tên / thứ tự cột (create or replace view); view phụ thuộc (v_order_item_details,
-- v_quote_queue, v_quote_waiting, v_data_quality) kế thừa qua f.* / d.*.
-- -----------------------------------------------------------------------------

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
    oi.unit_price_vnd,
    oi.batch_id,
    oi.needs_review,
    oi.review_reason,
    c.unit_cost_jpy,
    c.fx_rate_jpy_vnd,
    c.purchase_date,
    c.suggested_unit_price_vnd,
    c.unit_shipping_vnd,
    c.unit_packing_vnd,
    coalesce(c.unit_other_vnd, 0) as unit_other_vnd,
    round(c.unit_cost_jpy * c.fx_rate_jpy_vnd) as unit_cost_vnd
  from public.order_items oi
  join public.sales_orders so on so.id = oi.sales_order_id
  left join public.order_item_costs c on c.order_item_id = oi.id
),
calc as (
  select
    b.*,
    (b.price_status = 'ACCEPTED'
      and b.status not in ('CANCELLED', 'RETURNED')
      and b.unit_price_vnd is not null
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
    (select public.has_permission('finance.view_profit')) as can_profit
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
  calc.line_amount_vnd,
  calc.revenue_vnd,
  case when calc.can_profit then calc.total_cost_raw end as total_cost_vnd,
  case
    when calc.is_complete and calc.can_profit
    then calc.revenue_vnd - calc.total_cost_raw
  end as gross_profit_vnd,
  case
    when calc.is_complete and calc.revenue_vnd > 0 and calc.can_profit
    then round((calc.revenue_vnd - calc.total_cost_raw) / calc.revenue_vnd, 4)
  end as margin
from calc;

comment on view public.v_order_item_financials is
  'Doanh thu / chi phí / lợi nhuận từng dòng đơn. Dòng thiếu dữ liệu không bị ước đoán (is_complete = false). '
  'total_cost_vnd / gross_profit_vnd / margin = NULL khi thiếu finance.view_profit.';

-- Báo cáo theo đợt: giữ nguyên cột cũ; total_cost_vnd NULL khi thiếu finance.view_profit;
-- thêm created_at, ship_date ở cuối.
create or replace view public.v_batch_summary
with (security_invoker = true)
as
select
  b.id as batch_id,
  b.code,
  b.name,
  b.status,
  count(f.id) filter (where f.status not in ('CANCELLED')
                        and f.price_status <> 'REJECTED') as line_count,
  coalesce(sum(f.revenue_vnd), 0) as revenue_vnd,
  coalesce(sum(f.line_amount_vnd) filter (where f.price_status = 'QUOTED'
                                           and f.status not in ('CANCELLED', 'RETURNED')), 0) as expected_revenue_vnd,
  case
    when (select public.has_permission('finance.view_profit'))
    then sum(f.total_cost_vnd) filter (where f.is_complete)
  end as total_cost_vnd,
  case
    when (select public.has_permission('finance.view_profit'))
    then sum(f.gross_profit_vnd) filter (where f.is_complete)
  end as gross_profit_vnd,
  case
    when (select public.has_permission('finance.view_profit'))
         and sum(f.revenue_vnd) filter (where f.is_complete) > 0
    then round(sum(f.gross_profit_vnd) filter (where f.is_complete)
               / sum(f.revenue_vnd) filter (where f.is_complete), 4)
  end as margin,
  count(f.id) filter (where (f.needs_review or not f.is_complete)
                        and f.status not in ('CANCELLED')
                        and f.price_status <> 'REJECTED') as needs_review_count,
  b.chargeable_weight_kg,
  b.shipping_calculated_vnd,
  b.shipping_actual_vnd,
  b.carrier_id,
  b.tracking_no,
  b.created_at,
  b.ship_date
from public.batches b
left join public.v_order_item_financials f on f.batch_id = b.id
group by b.id;

-- Tổng hợp đơn: giữ nguyên cột cũ, thêm deposit_shortfall_vnd (cọc còn thiếu, ≥ 0) ở cuối.
create or replace view public.v_sales_order_summary
with (security_invoker = true)
as
select
  s.*,
  greatest(s.deposit_required_vnd - s.deposit_received_vnd, 0) as deposit_shortfall_vnd
from (
  select
    so.id,
    so.so_number,
    so.customer_id,
    cu.name as customer_name,
    so.order_date,
    so.status,
    so.deposit_pct,
    coalesce(sum(oi.qty * oi.unit_price_vnd)
             filter (where oi.price_status in ('QUOTED', 'ACCEPTED')
                       and oi.status not in ('CANCELLED', 'RETURNED')), 0) as quoted_total_vnd,
    round(coalesce(sum(oi.qty * oi.unit_price_vnd)
             filter (where oi.price_status in ('QUOTED', 'ACCEPTED')
                       and oi.status not in ('CANCELLED', 'RETURNED')), 0) * so.deposit_pct / 100) as deposit_required_vnd,
    (select coalesce(sum(pa.amount_vnd), 0)
       from public.payment_allocations pa
       join public.payments p on p.id = pa.payment_id
      where pa.sales_order_id = so.id and p.kind = 'deposit' and p.status = 'POSTED') as deposit_received_vnd,
    count(oi.id) as line_count,
    count(oi.id) filter (where oi.needs_review) as needs_review_count
  from public.sales_orders so
  join public.customers cu on cu.id = so.customer_id
  left join public.order_items oi on oi.sales_order_id = so.id
  group by so.id, cu.name
) s;
