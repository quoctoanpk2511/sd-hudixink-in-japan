-- =============================================================================
-- 20261211000200 · Hàng tồn → chuyển sang khách khác (PLAN §3.2.2, §3.8 P1)
--
-- Quyết định chủ shop (2026-12-10):
--   * Hàng tồn = dòng đơn price_status = 'REJECTED' và status ∈ (PURCHASED, PACKED, SHIPPED, ARRIVED_VN).
--     Không có view riêng: app đọc v_order_item_details lọc theo điều kiện trên.
--   * Giữ dòng cũ, tạo dòng MỚI ở đơn đích. Dòng đã chuyển mang trạng thái hàng mới TRANSFERRED
--     (kết thúc, không chuyển tay được) và được dòng mới trỏ về qua transferred_from_item_id.
--   * Chuyển một phần: SL n ≤ SL tồn. Phần còn lại vẫn là hàng tồn của dòng nguồn; ở đơn nguồn
--     sinh thêm một dòng TRANSFERRED SL n (để đơn cũ luôn thấy phần đã chuyển).
--   * Đơn đích: đơn đang mở của khách khác, hoặc đơn mới cho khách được chọn (≠ khách nguồn).
--     Dòng mới NOT_PRICED (vào "Chờ báo giá"), giữ nguyên giá vốn, giá gợi ý tính lại theo % lãi
--     của khách đích (cùng thứ tự ưu tiên như create_purchase).
--
-- Cờ ghi tin cậy riêng app.stock_transfer = 'on' (cục bộ theo giao dịch), CHỈ transfer_stock_item
-- đặt quanh đúng các câu ghi. guard_order_item / guard_order_item_cost bỏ qua kiểm tra khi cờ bật
-- (RPC đã tự kiểm tra quyền + điều kiện). Client không đặt được GUC (xem 20261209000400).
--
-- Rà soát các chỗ xử lý trạng thái đặc biệt — TRANSFERRED coi như CANCELLED (dòng không còn của khách):
--   * _refresh_order_status: không tính là dòng hoạt động          → ĐỊNH NGHĨA LẠI
--   * guard_sales_order: huỷ đơn khi mọi dòng CANCELLED / RETURNED / TRANSFERRED → ĐỊNH NGHĨA LẠI
--   * recalculate_batch: dòng TRANSFERRED không nhận phân bổ (dòng mới cùng đợt mang hàng,
--     tránh đếm cân / chi phí hai lần)                              → ĐỊNH NGHĨA LẠI
--   * cancel_purchase: chặn huỷ phiếu mua có dòng đã chuyển hàng tồn → ĐỊNH NGHĨA LẠI
--   * guard_order_item / guard_order_item_cost: khoá dòng TRANSFERRED → ĐỊNH NGHĨA LẠI
--   * Không cần sửa (dòng TRANSFERRED luôn có price_status = 'REJECTED', ràng buộc mới bên dưới):
--     _order_is_fully_paid / order_is_fully_paid (chỉ ACCEPTED), v_order_item_financials (doanh thu /
--     is_complete chỉ ACCEPTED), v_batch_summary (line_count / needs_review_count loại REJECTED,
--     doanh thu chỉ ACCEPTED / QUOTED), v_sales_order_summary (tổng chỉ QUOTED / ACCEPTED; line_count
--     vốn đếm cả dòng huỷ nên giữ nguyên), v_customer_balance / v_customer_ledger (chỉ ACCEPTED),
--     v_data_quality (loại REJECTED), v_quote_queue (status ∈ PURCHASED..ARRIVED_VN),
--     v_quote_waiting (chỉ QUOTED), quote_order_items (status ∈ PURCHASED..ARRIVED_VN),
--     respond_quote (chỉ QUOTED), create_purchase (chỉ CONFIRMED), set_order_items_status
--     (danh sách trạng thái không có TRANSFERRED), assign_items_to_batch / set_item_actual_costs
--     (guard chặn sửa dòng TRANSFERRED), item_status_transition_allowed (không có cặp nào tới /
--     từ TRANSFERRED).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Cột, trạng thái, ràng buộc
-- -----------------------------------------------------------------------------

alter table public.order_items drop constraint order_items_status_check;
alter table public.order_items add constraint order_items_status_check check (status in (
  'WISHLIST', 'CONFIRMED', 'PURCHASED', 'OUT_OF_STOCK', 'PACKED', 'SHIPPED',
  'ARRIVED_VN', 'DELIVERED', 'COMPLETED', 'CANCELLED', 'RETURNED', 'TRANSFERRED'));

-- Dòng đã chuyển luôn là hàng khách từ chối: mọi view lọc theo price_status tự loại nó.
alter table public.order_items add constraint order_items_transferred_rejected
  check (status <> 'TRANSFERRED' or price_status = 'REJECTED');

alter table public.order_items
  add column transferred_from_item_id uuid references public.order_items (id);
comment on column public.order_items.transferred_from_item_id is
  'Dòng mới nhận hàng tồn: trỏ về dòng TRANSFERRED ở đơn nguồn. Chỉ transfer_stock_item ghi.';
comment on column public.order_items.status is
  'Trạng thái hàng (PLAN §3.2.1). TRANSFERRED = hàng tồn đã chuyển sang đơn khách khác (kết thúc).';

-- Một dòng TRANSFERRED sinh đúng một dòng mới.
create unique index order_items_transferred_from_idx
  on public.order_items (transferred_from_item_id)
  where transferred_from_item_id is not null;

-- Quyền theo cột (20261210000200): thêm cột mới vào danh sách SELECT của authenticated.
grant select (transferred_from_item_id) on public.order_items to authenticated;

-- -----------------------------------------------------------------------------
-- 2. Cờ ghi tin cậy của chức năng chuyển hàng tồn
-- -----------------------------------------------------------------------------

create or replace function public._stock_transfer_write()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(current_setting('app.stock_transfer', true), '') = 'on';
$$;
comment on function public._stock_transfer_write() is
  'Cờ app.stock_transfer = on, chỉ transfer_stock_item đặt (cục bộ theo giao dịch). Dùng trong guard trigger.';

revoke execute on function public._stock_transfer_write() from public, anon, authenticated;
grant execute on function public._stock_transfer_write() to service_role;

-- -----------------------------------------------------------------------------
-- 3. Guard dòng đơn — bản 20261209000400 + TRANSFERRED / transferred_from_item_id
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

  -- Chuyển hàng tồn: transfer_stock_item đã kiểm tra quyền + điều kiện.
  if public._stock_transfer_write() then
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
    if new.transferred_from_item_id is not null then
      raise exception using errcode = '42501',
        message = 'Liên kết hàng tồn chỉ ghi qua chức năng Chuyển hàng tồn';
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

  -- Hàng tồn: liên kết và trạng thái TRANSFERRED chỉ do transfer_stock_item ghi; dòng đã chuyển khoá.
  if new.transferred_from_item_id is distinct from old.transferred_from_item_id then
    raise exception using errcode = '42501',
      message = 'Liên kết hàng tồn chỉ ghi qua chức năng Chuyển hàng tồn';
  end if;
  if old.status = 'TRANSFERRED' then
    raise exception 'Dòng % đã chuyển sang đơn khách khác, không sửa được', old.line_no;
  end if;
  if new.status = 'TRANSFERRED' then
    raise exception 'Trạng thái Đã chuyển khách chỉ đặt qua chức năng Chuyển hàng tồn';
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

      -- Hàng tồn nhận từ đơn khác: hàng đã có thật (giá vốn sao từ dòng nguồn), không quay về
      -- Đã chốt / Hết hàng — nếu không sẽ lọt lại danh sách đi mua và bị mua lần nữa.
      if new.transferred_from_item_id is not null and new.status in ('CONFIRMED', 'OUT_OF_STOCK') then
        raise exception 'Dòng % là hàng tồn chuyển từ đơn khác (đã có hàng), không chuyển về Đã chốt / Hết hàng được',
          old.line_no;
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
      -- I2: phải có dòng phiếu mua thuộc phiếu đang mở (hàng tồn nhận từ đơn khác: giá vốn sao từ
      -- dòng nguồn, phiếu mua nằm ở dòng nguồn)
      if new.transferred_from_item_id is null and not exists (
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
-- 4. Guard chi phí dòng đơn — bản 20261209000400 + khoá chi phí của dòng TRANSFERRED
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
-- 5. Trạng thái tổng của đơn — bản 20261209000400, TRANSFERRED không còn là dòng hoạt động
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
         count(*) filter (where oi.status not in ('CANCELLED', 'RETURNED', 'TRANSFERRED')),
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

-- -----------------------------------------------------------------------------
-- 6. Guard đơn hàng (header) — bản 20261209000400, huỷ đơn được khi chỉ còn dòng TRANSFERRED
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
        where oi.sales_order_id = new.id and oi.status not in ('CANCELLED', 'RETURNED', 'TRANSFERRED')) then
        raise exception 'Đơn còn dòng chưa huỷ; hãy huỷ các dòng trước';
      end if;
    end if;
    if new.customer_id is distinct from old.customer_id
       and exists (select 1 from public.payment_allocations pa where pa.sales_order_id = new.id) then
      raise exception 'Đơn đã có thanh toán, không đổi khách hàng được';
    end if;
    -- Đơn có dòng nhận / đã chuyển hàng tồn: "khác khách" là điều kiện lúc chuyển, không đổi khách nữa.
    if new.customer_id is distinct from old.customer_id
       and exists (
         select 1 from public.order_items oi
         where oi.sales_order_id = new.id
           and (oi.status = 'TRANSFERRED' or oi.transferred_from_item_id is not null)) then
      raise exception 'Đơn có hàng tồn đã chuyển / nhận từ đơn khác, không đổi khách hàng được';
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

-- -----------------------------------------------------------------------------
-- 7. Huỷ phiếu mua — bản 20261209000400 + chặn khi hàng của phiếu đã chuyển sang khách khác.
-- Dòng phiếu mua trỏ vào dòng nguồn; chuyển toàn bộ → dòng nguồn TRANSFERRED, chuyển một phần →
-- dòng nguồn có lịch sử 'transferred_to'. Hàng đã nằm ở đơn khác (giá vốn sao theo), nên huỷ phiếu
-- sẽ làm lệch giá vốn / trạng thái → CHẶN (thông báo rõ dòng nào).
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
-- 8. Tính lại đợt — bản 20261209000400, dòng TRANSFERRED không tham gia phân bổ
-- (dòng mới ở đơn đích giữ batch_id và mang hàng; tính cả hai sẽ đếm cân / chi phí hai lần).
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
    where oi.batch_id = p_batch_id and oi.status not in ('CANCELLED', 'TRANSFERRED') and c.shipping_override;
    if v_ship_pool < 0 or v_pack_pool < 0 then
      raise exception 'Tổng chi phí nhập tay vượt tổng chi phí của đợt %', b.code;
    end if;
  end if;

  -- 3. Mọi dòng tham gia (trừ CANCELLED, TRANSFERRED), thứ tự cố định (so_number, line_no)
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
    and oi.status not in ('CANCELLED', 'TRANSFERRED');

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
-- 9. RPC chuyển hàng tồn
--
-- transfer_stock_item(p_item_id, p_qty, p_target_order_id, p_new_order_customer_id, p_note) → uuid
--   Trả id dòng mới N ở đơn đích. Không trả dữ liệu giá vốn.
--   * Quyền: order.update; tạo đơn mới cần thêm order.create.
--   * Đúng một trong p_target_order_id (đơn đang mở, khác đơn nguồn, khác khách nguồn) /
--     p_new_order_customer_id (khách đang hoạt động, khác khách nguồn).
--   * Nguồn phải là hàng tồn (REJECTED + PURCHASED / PACKED / SHIPPED / ARRIVED_VN), không thuộc
--     đợt đã đóng sổ (dòng mới trong đợt đóng sổ sẽ không báo giá được).
--   * Toàn bộ SL: dòng nguồn → TRANSFERRED (T = dòng nguồn).
--     Một phần: dòng nguồn giảm SL (vẫn là hàng tồn); ở đơn nguồn sinh dòng T (TRANSFERRED, SL n,
--     sao biến thể / lời khách / đợt / giá đã báo / bản ghi chi phí).
--   * Dòng N ở đơn đích: cùng trạng thái hàng, cùng đợt, NOT_PRICED, transferred_from_item_id = T.
--     Chi phí: sao giá vốn / tỷ giá / ngày mua / người bán / ước tính / thực tế; % lãi và giá gợi ý
--     tính lại theo khách đích (khách → sản phẩm → mặc định, như create_purchase).
--   * Lịch sử: 'transferred_to' trên dòng nguồn (và T nếu tách), 'transferred_from' trên N; đổi
--     trạng thái / SL do trigger log_order_item_change ghi.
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
    select coalesce(cu.markup_pct, p.markup_pct, v_def_mk) into v_markup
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

comment on function public.transfer_stock_item(uuid, numeric, uuid, uuid, text) is
  'Chuyển hàng tồn (khách từ chối, đã mua, chưa giao) sang đơn khách khác, giữ nguyên giá vốn. '
  'Trả id dòng mới ở đơn nhận. Cần order.update (+ order.create khi tạo đơn mới).';

revoke execute on function public.transfer_stock_item(uuid, numeric, uuid, uuid, text) from public, anon;
grant execute on function public.transfer_stock_item(uuid, numeric, uuid, uuid, text) to authenticated, service_role;
