-- =============================================================================
-- Guard dòng đơn cho quy trình mới — bản 20261211000200, đổi bốn chỗ:
--   1. Dòng sinh từ báo giá (cờ ghi tin cậy) được mang sẵn giá khách đã đồng ý.
--   2. Giá khách đã đồng ý mở lại được qua reopen_item_price (cờ ghi tin cậy).
--   3. Không đổi sản phẩm của mục đã có giá khách đồng ý.
--   4. Chuyến xách tay: gửi đi cần tên người xách thay cho đơn vị vận chuyển + mã vận đơn.
-- =============================================================================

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
  v_mode     text;
  v_courier  text;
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
       or (not v_trusted and (
         new.price_status <> 'NOT_PRICED'
         or new.unit_price_vnd is not null
         or new.quoted_at is not null or new.accepted_at is not null))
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
  if new.variant_id is distinct from old.variant_id and old.price_status = 'ACCEPTED' then
    raise exception 'Dòng % khách đã đồng ý giá, không đổi sản phẩm được; hãy huỷ mục này và thêm mục mới', old.line_no;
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
      select b.carrier_id, b.tracking_no, b.transport_mode, b.courier_name
      into v_carrier, v_tracking, v_mode, v_courier
      from public.batches b where b.id = new.batch_id;
      if v_mode = 'HAND_CARRY' then
        if nullif(btrim(v_courier), '') is null then
          raise exception 'Chuyến xách tay của dòng % phải có tên người xách trước khi chuyển Đã chuyển', old.line_no;
        end if;
      elsif new.batch_id is null or v_carrier is null or nullif(btrim(v_tracking), '') is null then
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
    if old.price_status = 'ACCEPTED' and not v_trusted then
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
