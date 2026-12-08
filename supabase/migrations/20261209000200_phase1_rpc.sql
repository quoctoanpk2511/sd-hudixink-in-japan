-- =============================================================================
-- 20261209000200 · Giai đoạn 1 — RPC (phần 2/3). Hợp đồng: docs/contracts/phase1.md §1.3.
-- Mọi RPC: plpgsql, security invoker (RLS + guard trigger áp dụng) trừ khi ghi definer,
-- search_path = '', kiểm tra quyền bằng require_permission, lỗi nghiệp vụ tiếng Việt.
-- Ghi chú: INSERT không dùng RETURNING (cần policy SELECT); id sinh sẵn bằng gen_random_uuid().
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Tìm sản phẩm gần đúng (không phân biệt dấu)
-- -----------------------------------------------------------------------------

create or replace function public.search_variants(p_query text, p_limit int default 10)
returns table (
  variant_id    uuid,
  product_id    uuid,
  sku           text,
  variant_sku   text,
  product_name  text,
  variant_label text,
  brand_name    text,
  weight_g      int,
  ref_cost_jpy  numeric,
  score         real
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
      v.ref_cost_jpy  as c_cost,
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
    c_score
  from cand
  where c_score >= 0.3
  order by c_score desc, c_product_name, c_label
  limit v_limit;
end;
$$;

-- -----------------------------------------------------------------------------
-- Đơn hàng
-- -----------------------------------------------------------------------------

-- Thêm dòng vào đơn (dùng chung cho create_sales_order / add_order_items).
-- p_items: [{requested_text, variant_id?, qty, note?}]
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

create or replace function public.create_sales_order(
  p_customer_id uuid,
  p_address_id  uuid,
  p_order_date  date,
  p_channel     text,
  p_deposit_pct numeric,
  p_note        text,
  p_items       jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid := gen_random_uuid();
begin
  perform public.require_permission('order.create');
  if p_customer_id is null or not exists (select 1 from public.customers c where c.id = p_customer_id) then
    raise exception 'Không tìm thấy khách hàng';
  end if;
  if p_address_id is not null and not exists (
    select 1 from public.customer_addresses a where a.id = p_address_id and a.customer_id = p_customer_id) then
    raise exception 'Địa chỉ nhận không thuộc khách hàng này';
  end if;
  if p_deposit_pct is not null and (p_deposit_pct < 0 or p_deposit_pct > 100) then
    raise exception '%% cọc phải trong khoảng 0–100';
  end if;

  insert into public.sales_orders (id, customer_id, address_id, order_date, channel, deposit_pct, note)
  values (
    v_id, p_customer_id, p_address_id, coalesce(p_order_date, current_date),
    coalesce(nullif(btrim(p_channel), ''), 'zalo'),
    coalesce(p_deposit_pct, public.setting_numeric('default_deposit_pct'), 0),
    nullif(btrim(p_note), ''));

  perform public._insert_order_items(v_id, p_items);
  return v_id;
end;
$$;

create or replace function public.add_order_items(p_order_id uuid, p_items jsonb)
returns int
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_status text;
begin
  perform public.require_permission('order.update');
  select so.status into v_status from public.sales_orders so where so.id = p_order_id;
  if not found then
    raise exception 'Không tìm thấy đơn hàng';
  end if;
  if v_status <> 'OPEN' then
    raise exception 'Đơn đã hoàn tất / đã huỷ, không thêm dòng được';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Cần ít nhất một dòng';
  end if;
  return public._insert_order_items(p_order_id, p_items);
end;
$$;

-- Đổi trạng thái hàng loạt. Luật chuyển + quyền + điều kiện do guard_order_item kiểm tra.
create or replace function public.set_order_items_status(
  p_item_ids uuid[],
  p_status   text,
  p_note     text default null
)
returns int
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_want  int;
  v_found int;
  v_need  int;
  v_count int;
  v_order uuid;
begin
  if p_status is null or p_status not in (
    'WISHLIST', 'CONFIRMED', 'PURCHASED', 'OUT_OF_STOCK', 'PACKED', 'SHIPPED',
    'ARRIVED_VN', 'DELIVERED', 'COMPLETED', 'CANCELLED', 'RETURNED') then
    raise exception 'Trạng thái không hợp lệ: %', p_status;
  end if;
  if p_status in ('CANCELLED', 'RETURNED') and nullif(btrim(p_note), '') is null then
    raise exception 'Huỷ / trả hàng phải ghi lý do';
  end if;
  if p_item_ids is null or cardinality(p_item_ids) = 0 then
    return 0;
  end if;

  select count(distinct x) into v_want from unnest(p_item_ids) x;
  select count(*), count(*) filter (where oi.status <> p_status)
  into v_found, v_need
  from public.order_items oi where oi.id = any (p_item_ids);
  if v_found <> v_want then
    raise exception 'Không tìm thấy % / % dòng đơn', v_want - v_found, v_want;
  end if;

  perform pg_catalog.set_config('app.status_note', coalesce(btrim(p_note), ''), true);
  update public.order_items set status = p_status
  where id = any (p_item_ids) and status <> p_status;
  get diagnostics v_count = row_count;
  perform pg_catalog.set_config('app.status_note', '', true);

  if v_count <> v_need then
    raise exception using errcode = '42501', message = 'Bạn không có quyền đổi trạng thái các dòng này';
  end if;

  for v_order in
    select distinct oi.sales_order_id from public.order_items oi where oi.id = any (p_item_ids)
  loop
    perform public.refresh_order_status(v_order);
  end loop;

  return v_count;
end;
$$;

-- -----------------------------------------------------------------------------
-- Phiếu mua
-- -----------------------------------------------------------------------------

-- p_items: [{order_item_id, qty?, unit_cost_jpy}]. qty bỏ trống = SL dòng đơn; khác SL dòng → lỗi.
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

  -- Đơn vị vận chuyển mặc định để ước tính cước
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

    insert into public.purchase_items (purchase_id, order_item_id, variant_id, qty, unit_cost_jpy)
    values (v_id, v_oi_id, v_variant, v_qty, v_cost);

    v_ship := case
      when v_weight is not null and v_rate is not null
      then round(v_weight / 1000.0 * v_rate * case when v_rate_cur = 'JPY' then v_fx else 1 end)
    end;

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

    update public.order_items set status = 'PURCHASED' where id = v_oi_id;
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

create or replace function public.cancel_purchase(p_purchase_id uuid, p_reason text)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_status text;
  v_po     text;
  r        record;
begin
  perform public.require_permission('purchase.write');
  if nullif(btrim(p_reason), '') is null then
    raise exception 'Huỷ phiếu mua phải ghi lý do';
  end if;
  select p.status, p.po_number into v_status, v_po from public.purchases p where p.id = p_purchase_id;
  if not found then
    raise exception 'Không tìm thấy phiếu mua';
  end if;
  if v_status = 'CANCELLED' then
    raise exception 'Phiếu mua % đã huỷ', v_po;
  end if;

  update public.purchases
  set status = 'CANCELLED',
      note = concat_ws(E'\n', nullif(note, ''), 'Huỷ: ' || btrim(p_reason))
  where id = p_purchase_id;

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
  loop
    update public.order_items set status = 'CONFIRMED' where id = r.id;
    if r.price_status = 'NOT_PRICED' then
      update public.order_item_costs
      set unit_cost_jpy = null, fx_rate_jpy_vnd = null, purchase_date = null, vendor_id = null,
          est_unit_shipping_vnd = null, est_unit_packing_vnd = null, markup_pct = null,
          suggested_unit_price_vnd = null
      where order_item_id = r.id;
    end if;
  end loop;
  perform pg_catalog.set_config('app.status_note', '', true);
end;
$$;

-- -----------------------------------------------------------------------------
-- Báo giá
-- -----------------------------------------------------------------------------

-- p_items: [{order_item_id, unit_price_vnd}]
create or replace function public.quote_order_items(p_items jsonb)
returns int
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_item   jsonb;
  v_idx    bigint;
  v_id     uuid;
  v_price  numeric;
  v_status text;
  v_pstat  text;
  v_n      int;
  v_count  int := 0;
begin
  perform public.require_permission('quote.write');
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Cần ít nhất một dòng để báo giá';
  end if;

  for v_item, v_idx in
    select t.e, t.i from jsonb_array_elements(p_items) with ordinality as t(e, i)
  loop
    v_id := nullif(btrim(v_item ->> 'order_item_id'), '')::uuid;
    v_price := nullif(btrim(v_item ->> 'unit_price_vnd'), '')::numeric;
    if v_id is null then
      raise exception 'Dòng %: thiếu dòng đơn hàng', v_idx;
    end if;
    if v_price is null or v_price < 0 or v_price <> trunc(v_price) then
      raise exception 'Dòng %: giá bán phải là số nguyên VND ≥ 0', v_idx;
    end if;

    select oi.status, oi.price_status into v_status, v_pstat
    from public.order_items oi where oi.id = v_id;
    if not found then
      raise exception 'Dòng %: không tìm thấy dòng đơn hàng', v_idx;
    end if;
    if v_status not in ('PURCHASED', 'PACKED', 'SHIPPED', 'ARRIVED_VN') then
      raise exception 'Dòng %: chỉ báo giá dòng đã mua và chưa giao (đang ở trạng thái %)', v_idx, v_status;
    end if;
    if v_pstat = 'ACCEPTED' then
      raise exception 'Dòng %: khách đã đồng ý giá, không báo giá lại được', v_idx;
    end if;

    update public.order_items
    set unit_price_vnd = v_price, price_status = 'QUOTED'
    where id = v_id;
    get diagnostics v_n = row_count;
    if v_n <> 1 then
      raise exception using errcode = '42501', message = 'Bạn không có quyền báo giá dòng này';
    end if;
    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;

create or replace function public.respond_quote(
  p_item_ids uuid[],
  p_accepted boolean,
  p_note     text default null
)
returns int
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_want  int;
  v_found int;
  v_bad   int;
  v_count int;
begin
  perform public.require_permission('quote.accept');
  if p_accepted is null then
    raise exception 'Cần chọn khách đồng ý hay từ chối';
  end if;
  if p_item_ids is null or cardinality(p_item_ids) = 0 then
    return 0;
  end if;

  select count(distinct x) into v_want from unnest(p_item_ids) x;
  select count(*), count(*) filter (where oi.price_status <> 'QUOTED' or oi.status in ('CANCELLED', 'RETURNED'))
  into v_found, v_bad
  from public.order_items oi where oi.id = any (p_item_ids);
  if v_found <> v_want then
    raise exception 'Không tìm thấy % / % dòng đơn', v_want - v_found, v_want;
  end if;
  if v_bad > 0 then
    raise exception 'Chỉ ghi nhận phản hồi cho dòng Đã báo giá (% dòng không hợp lệ)', v_bad;
  end if;

  update public.order_items
  set price_status = case when p_accepted then 'ACCEPTED' else 'REJECTED' end,
      accept_note = nullif(btrim(p_note), '')
  where id = any (p_item_ids);
  get diagnostics v_count = row_count;
  if v_count <> v_want then
    raise exception using errcode = '42501', message = 'Bạn không có quyền ghi nhận phản hồi các dòng này';
  end if;

  if p_accepted then
    update public.product_variants pv
    set last_price_vnd = oi.unit_price_vnd
    from public.order_items oi
    where oi.id = any (p_item_ids) and pv.id = oi.variant_id;
  end if;

  return v_count;
end;
$$;

-- -----------------------------------------------------------------------------
-- Đợt vận chuyển
-- -----------------------------------------------------------------------------

create or replace function public.assign_items_to_batch(p_item_ids uuid[], p_batch_id uuid)
returns int
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_bstatus text;
  v_bcode   text;
  v_want    int;
  v_found   int;
  v_need    int;
  v_count   int;
begin
  perform public.require_permission('batch.write');
  if p_item_ids is null or cardinality(p_item_ids) = 0 then
    return 0;
  end if;

  if p_batch_id is not null then
    select b.status, b.code into v_bstatus, v_bcode from public.batches b where b.id = p_batch_id;
    if not found then
      raise exception 'Không tìm thấy đợt';
    end if;
    if v_bstatus in ('CLOSED', 'CANCELLED') then
      raise exception 'Đợt % đã đóng sổ / đã huỷ, không gán thêm dòng được', v_bcode;
    end if;
  end if;

  select count(distinct x) into v_want from unnest(p_item_ids) x;
  select count(*), count(*) filter (where oi.batch_id is distinct from p_batch_id)
  into v_found, v_need
  from public.order_items oi where oi.id = any (p_item_ids);
  if v_found <> v_want then
    raise exception 'Không tìm thấy % / % dòng đơn', v_want - v_found, v_want;
  end if;
  if exists (
    select 1 from public.order_items oi
    where oi.id = any (p_item_ids)
      and oi.batch_id is distinct from p_batch_id
      and oi.status in ('SHIPPED', 'ARRIVED_VN', 'DELIVERED', 'COMPLETED', 'CANCELLED', 'RETURNED')) then
    raise exception 'Dòng đã gửi đi hoặc đã huỷ không đổi đợt được';
  end if;
  if p_batch_id is null and exists (
    select 1 from public.order_items oi where oi.id = any (p_item_ids) and oi.status = 'PACKED') then
    raise exception 'Dòng Đã đóng gói phải chuyển về Đã mua trước khi gỡ khỏi đợt';
  end if;

  update public.order_items set batch_id = p_batch_id
  where id = any (p_item_ids) and batch_id is distinct from p_batch_id;
  get diagnostics v_count = row_count;
  if v_count <> v_need then
    raise exception using errcode = '42501', message = 'Bạn không có quyền đổi đợt các dòng này';
  end if;
  return v_count;
end;
$$;

create or replace function public.create_batch(p_name text, p_carrier_id uuid, p_note text)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id       uuid := gen_random_uuid();
  v_basis    text;
  v_divisor  int;
  v_rate     numeric;
  v_currency text;
  v_min_fee  numeric;
begin
  perform public.require_permission('batch.write');
  if p_carrier_id is not null then
    select c.weight_basis, c.volumetric_divisor, c.rate_per_kg, c.rate_currency, c.min_fee
    into v_basis, v_divisor, v_rate, v_currency, v_min_fee
    from public.carriers c where c.id = p_carrier_id;
    if not found then
      raise exception 'Không tìm thấy đơn vị vận chuyển';
    end if;
  end if;

  insert into public.batches (
    id, name, carrier_id, weight_basis, volumetric_divisor, rate_per_kg, rate_currency, min_fee,
    allocation_method, note)
  values (
    v_id, nullif(btrim(p_name), ''), p_carrier_id,
    coalesce(v_basis, public.setting_text('default_weight_basis'), 'actual'),
    coalesce(v_divisor, public.setting_numeric('default_volumetric_divisor')::int, 6000),
    v_rate,
    coalesce(v_currency, 'VND'),
    v_min_fee,
    coalesce(public.setting_text('default_allocation_method'), 'by_weight'),
    nullif(btrim(p_note), ''));
  return v_id;
end;
$$;

-- Tính cân tính cước + cước tính ra, và phân bổ chi phí thực tế xuống dòng (PLAN §3.5.1, §3.6).
-- Dòng tham gia phân bổ: mọi dòng của đợt trừ CANCELLED, thứ tự cố định (so_number, line_no).
-- by_weight / by_qty: phân bổ lại mọi dòng (bỏ cờ shipping_override).
-- manual: dòng shipping_override giữ nguyên; phần còn lại (tổng − phần nhập tay) chia theo cân.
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
  v_ids         uuid[];
  v_qtys        numeric[];
  v_weights     numeric[];
  v_labels      text[];
  v_missing     text;
  v_basis       text;
  v_alloc_ship  numeric[];
  v_alloc_pack  numeric[];
  v_alloc_other numeric[];
begin
  perform public.require_permission('batch.write');
  select * into b from public.batches where id = p_batch_id;
  if not found then
    raise exception 'Không tìm thấy đợt';
  end if;
  if b.status = 'CLOSED' then
    raise exception 'Đợt % đã đóng sổ, không tính lại được', b.code;
  end if;
  if b.status = 'CANCELLED' then
    raise exception 'Đợt % đã huỷ', b.code;
  end if;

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

  update public.batches
  set chargeable_weight_kg = round(v_charge, 3),
      shipping_calculated_vnd = v_calc,
      fx_rate_jpy_vnd = coalesce(v_fx, fx_rate_jpy_vnd)
  where id = p_batch_id;

  -- 2. Tổng chi phí cần phân bổ
  v_ship_pool := b.shipping_actual_vnd;
  select coalesce(sum(c.amount_vnd) filter (where c.type = 'packing'), 0),
         coalesce(sum(c.amount_vnd) filter (where c.type in ('customs', 'other')), 0)
  into v_pack_pool, v_other_pool
  from public.batch_costs c where c.batch_id = p_batch_id;

  if b.allocation_method = 'manual' then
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

  -- 3. Dòng tham gia phân bổ
  select coalesce(array_agg(oi.id order by so.so_number, oi.line_no), '{}'),
         coalesce(array_agg(oi.qty order by so.so_number, oi.line_no), '{}'),
         coalesce(array_agg(oi.qty * pv.weight_g order by so.so_number, oi.line_no), '{}'),
         coalesce(array_agg(so.so_number || ' dòng ' || oi.line_no order by so.so_number, oi.line_no), '{}')
  into v_ids, v_qtys, v_weights, v_labels
  from public.order_items oi
  join public.sales_orders so on so.id = oi.sales_order_id
  left join public.product_variants pv on pv.id = oi.variant_id
  left join public.order_item_costs c on c.order_item_id = oi.id
  where oi.batch_id = p_batch_id
    and oi.status <> 'CANCELLED'
    and not (b.allocation_method = 'manual' and coalesce(c.shipping_override, false));

  if cardinality(v_ids) = 0 then
    return;
  end if;

  v_basis := case when b.allocation_method = 'by_qty' then 'by_qty' else 'by_weight' end;
  if v_basis = 'by_qty' then
    v_weights := v_qtys;
  elsif coalesce(v_ship_pool, 0) > 0 or v_pack_pool > 0 or v_other_pool > 0 then
    select string_agg(v_labels[k], ', ') into v_missing
    from generate_subscripts(v_weights, 1) k where v_weights[k] is null;
    if v_missing is not null then
      raise exception 'Không phân bổ theo khối lượng được: thiếu cân nặng sản phẩm ở %', v_missing;
    end if;
  end if;

  v_alloc_ship := case
    when v_ship_pool is null then null
    when v_ship_pool = 0 then array_fill(0::numeric, array[cardinality(v_ids)])
    else public.allocate_amounts(v_ship_pool, v_weights)
  end;
  v_alloc_pack := case
    when v_pack_pool = 0 then array_fill(0::numeric, array[cardinality(v_ids)])
    else public.allocate_amounts(v_pack_pool, v_weights)
  end;
  v_alloc_other := case
    when v_other_pool = 0 then array_fill(0::numeric, array[cardinality(v_ids)])
    else public.allocate_amounts(v_other_pool, v_weights)
  end;
  if (v_ship_pool > 0 and v_alloc_ship is null) or v_alloc_pack is null or v_alloc_other is null then
    raise exception 'Không phân bổ được: tổng trọng số của đợt % bằng 0', b.code;
  end if;

  -- 4. Ghi đơn giá / đv = round(phần của dòng / qty)
  for i in 1 .. cardinality(v_ids) loop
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
  end loop;
end;
$$;

-- Nhập tay cước / đóng gói / đv cho một dòng (đặt shipping_override). NULL = giữ giá trị hiện có.
create or replace function public.set_item_actual_costs(
  p_order_item_id     uuid,
  p_unit_shipping_vnd numeric,
  p_unit_packing_vnd  numeric
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_n int;
begin
  perform public.require_permission('batch.write');
  if p_unit_shipping_vnd is null and p_unit_packing_vnd is null then
    raise exception 'Cần nhập cước hoặc đóng gói / đv';
  end if;
  if (p_unit_shipping_vnd is not null and (p_unit_shipping_vnd < 0 or p_unit_shipping_vnd <> trunc(p_unit_shipping_vnd)))
     or (p_unit_packing_vnd is not null and (p_unit_packing_vnd < 0 or p_unit_packing_vnd <> trunc(p_unit_packing_vnd))) then
    raise exception 'Chi phí / đv phải là số nguyên VND ≥ 0';
  end if;
  if not exists (select 1 from public.order_items oi where oi.id = p_order_item_id) then
    raise exception 'Không tìm thấy dòng đơn hàng';
  end if;

  insert into public.order_item_costs as c (order_item_id, unit_shipping_vnd, unit_packing_vnd, shipping_override)
  values (p_order_item_id, p_unit_shipping_vnd, p_unit_packing_vnd, true)
  on conflict (order_item_id) do update set
    unit_shipping_vnd = coalesce(excluded.unit_shipping_vnd, c.unit_shipping_vnd),
    unit_packing_vnd  = coalesce(excluded.unit_packing_vnd, c.unit_packing_vnd),
    shipping_override = true;
  get diagnostics v_n = row_count;
  if v_n <> 1 then
    raise exception using errcode = '42501', message = 'Bạn không có quyền nhập chi phí dòng này';
  end if;
end;
$$;

create or replace function public.close_batch(p_batch_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_status text;
  v_code   text;
  v_n      int;
begin
  perform public.require_permission('batch.close');
  select b.status, b.code into v_status, v_code from public.batches b where b.id = p_batch_id;
  if not found then
    raise exception 'Không tìm thấy đợt';
  end if;
  if v_status = 'CLOSED' then
    raise exception 'Đợt % đã đóng sổ', v_code;
  end if;
  if v_status = 'CANCELLED' then
    raise exception 'Đợt % đã huỷ, không đóng sổ được', v_code;
  end if;
  update public.batches set status = 'CLOSED' where id = p_batch_id;
  get diagnostics v_n = row_count;
  if v_n <> 1 then
    raise exception using errcode = '42501', message = 'Bạn không có quyền sửa đợt này';
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- Thanh toán
-- -----------------------------------------------------------------------------

-- p_allocations: [{sales_order_id, amount_vnd}], tổng ≤ p_amount_vnd, đơn phải của khách.
create or replace function public.record_payment(
  p_customer_id uuid,
  p_amount_vnd  numeric,
  p_kind        text,
  p_method      text,
  p_paid_at     timestamptz,
  p_reference   text,
  p_note        text,
  p_allocations jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id     uuid := gen_random_uuid();
  v_kind   text := coalesce(nullif(btrim(p_kind), ''), 'payment');
  v_method text := coalesce(nullif(btrim(p_method), ''), 'bank_transfer');
  v_item   jsonb;
  v_idx    bigint;
  v_so     uuid;
  v_amt    numeric;
  v_sum    numeric := 0;
  v_cust   uuid;
  v_orders uuid[] := '{}'::uuid[];
  v_order  uuid;
begin
  perform public.require_permission('payment.write');
  if p_customer_id is null or not exists (select 1 from public.customers c where c.id = p_customer_id) then
    raise exception 'Không tìm thấy khách hàng';
  end if;
  if p_amount_vnd is null or p_amount_vnd <= 0 or p_amount_vnd <> trunc(p_amount_vnd) then
    raise exception 'Số tiền phải là số nguyên VND > 0';
  end if;
  if v_kind not in ('deposit', 'payment', 'refund') then
    raise exception 'Loại thanh toán không hợp lệ: %', v_kind;
  end if;
  if v_method not in ('cash', 'bank_transfer', 'momo', 'other') then
    raise exception 'Phương thức thanh toán không hợp lệ: %', v_method;
  end if;
  if p_allocations is not null and jsonb_typeof(p_allocations) <> 'array' then
    raise exception 'Phân bổ phải là mảng JSON';
  end if;

  insert into public.payments (id, customer_id, paid_at, amount_vnd, kind, method, reference, note)
  values (v_id, p_customer_id, coalesce(p_paid_at, now()), p_amount_vnd, v_kind, v_method,
          nullif(btrim(p_reference), ''), nullif(btrim(p_note), ''));

  for v_item, v_idx in
    select t.e, t.i from jsonb_array_elements(coalesce(p_allocations, '[]'::jsonb)) with ordinality as t(e, i)
  loop
    v_so := nullif(btrim(v_item ->> 'sales_order_id'), '')::uuid;
    v_amt := nullif(btrim(v_item ->> 'amount_vnd'), '')::numeric;
    if v_so is null then
      raise exception 'Phân bổ %: thiếu đơn hàng', v_idx;
    end if;
    if v_amt is null or v_amt <= 0 or v_amt <> trunc(v_amt) then
      raise exception 'Phân bổ %: số tiền phải là số nguyên VND > 0', v_idx;
    end if;
    if v_so = any (v_orders) then
      raise exception 'Phân bổ %: đơn hàng bị lặp', v_idx;
    end if;
    select so.customer_id into v_cust from public.sales_orders so where so.id = v_so;
    if not found then
      raise exception 'Phân bổ %: không tìm thấy đơn hàng', v_idx;
    end if;
    if v_cust <> p_customer_id then
      raise exception 'Phân bổ %: đơn hàng không thuộc khách này', v_idx;
    end if;
    v_sum := v_sum + v_amt;
    v_orders := v_orders || v_so;
    insert into public.payment_allocations (payment_id, sales_order_id, amount_vnd)
    values (v_id, v_so, v_amt);
  end loop;

  if v_sum > p_amount_vnd then
    raise exception 'Tổng phân bổ (%) vượt số tiền thanh toán (%)', v_sum, p_amount_vnd;
  end if;

  foreach v_order in array v_orders loop
    perform public.refresh_order_status(v_order);
  end loop;
  return v_id;
end;
$$;

create or replace function public.cancel_payment(p_payment_id uuid, p_reason text)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_status text;
  v_n      int;
  v_order  uuid;
begin
  perform public.require_permission('payment.write');
  if nullif(btrim(p_reason), '') is null then
    raise exception 'Huỷ thanh toán phải ghi lý do';
  end if;
  select p.status into v_status from public.payments p where p.id = p_payment_id;
  if not found then
    raise exception 'Không tìm thấy khoản thanh toán';
  end if;
  if v_status = 'CANCELLED' then
    raise exception 'Khoản thanh toán đã huỷ';
  end if;
  update public.payments
  set status = 'CANCELLED',
      note = concat_ws(E'\n', nullif(note, ''), 'Huỷ: ' || btrim(p_reason))
  where id = p_payment_id;
  get diagnostics v_n = row_count;
  if v_n <> 1 then
    raise exception using errcode = '42501', message = 'Bạn không có quyền huỷ khoản thanh toán này';
  end if;
  for v_order in
    select pa.sales_order_id from public.payment_allocations pa where pa.payment_id = p_payment_id
  loop
    perform public.refresh_order_status(v_order);
  end loop;
end;
$$;

-- Trạng thái tổng của đơn (definer: chạy được sau thao tác của mọi vai trò).
-- Mọi dòng chưa huỷ / trả đã DELIVERED/COMPLETED và đơn đã thanh toán đủ → dòng + đơn COMPLETED.
-- Mọi dòng CANCELLED → đơn CANCELLED. Còn lại OPEN. Đơn chưa có dòng giữ nguyên.
create or replace function public.refresh_order_status(p_order_id uuid)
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
  v_cancelled int;
  v_new       text;
begin
  if (select auth.uid()) is not null then
    perform public.require_permission('order.read');
  end if;
  select so.status into v_cur from public.sales_orders so where so.id = p_order_id;
  if not found then
    raise exception 'Không tìm thấy đơn hàng';
  end if;

  select count(*),
         count(*) filter (where oi.status not in ('CANCELLED', 'RETURNED')),
         count(*) filter (where oi.status in ('DELIVERED', 'COMPLETED')),
         count(*) filter (where oi.status = 'CANCELLED')
  into v_total, v_active, v_delivered, v_cancelled
  from public.order_items oi where oi.sales_order_id = p_order_id;

  if v_active > 0 and v_delivered = v_active and public.order_is_fully_paid(p_order_id) then
    update public.order_items set status = 'COMPLETED'
    where sales_order_id = p_order_id and status = 'DELIVERED';
  end if;

  select count(*) filter (where oi.status = 'COMPLETED') into v_completed
  from public.order_items oi where oi.sales_order_id = p_order_id;

  v_new := case
    when v_total = 0 then v_cur
    when v_active > 0 and v_completed = v_active then 'COMPLETED'
    when v_cancelled = v_total then 'CANCELLED'
    else 'OPEN'
  end;

  if v_new is distinct from v_cur then
    update public.sales_orders set status = v_new where id = p_order_id;
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- Quản trị người dùng (definer: đọc auth.users)
-- -----------------------------------------------------------------------------

create or replace function public.admin_list_users()
returns table (
  id              uuid,
  email           text,
  full_name       text,
  region          text,
  is_active       boolean,
  role_codes      text[],
  last_sign_in_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  perform public.require_permission('user.manage');
  return query
  select
    p.id,
    u.email::text,
    p.full_name,
    p.region,
    p.is_active,
    coalesce(array(
      select r.code from public.user_roles ur
      join public.roles r on r.id = ur.role_id
      where ur.user_id = p.id
      order by r.code), '{}'::text[]),
    u.last_sign_in_at
  from public.profiles p
  join auth.users u on u.id = p.id
  order by p.full_name, u.email;
end;
$$;

-- -----------------------------------------------------------------------------
-- Quyền thực thi
-- -----------------------------------------------------------------------------

revoke execute on function public.search_variants(text, int) from public, anon;
revoke execute on function public._insert_order_items(uuid, jsonb) from public, anon;
revoke execute on function public.create_sales_order(uuid, uuid, date, text, numeric, text, jsonb) from public, anon;
revoke execute on function public.add_order_items(uuid, jsonb) from public, anon;
revoke execute on function public.set_order_items_status(uuid[], text, text) from public, anon;
revoke execute on function public.create_purchase(uuid, date, text, jsonb) from public, anon;
revoke execute on function public.cancel_purchase(uuid, text) from public, anon;
revoke execute on function public.quote_order_items(jsonb) from public, anon;
revoke execute on function public.respond_quote(uuid[], boolean, text) from public, anon;
revoke execute on function public.assign_items_to_batch(uuid[], uuid) from public, anon;
revoke execute on function public.create_batch(text, uuid, text) from public, anon;
revoke execute on function public.recalculate_batch(uuid) from public, anon;
revoke execute on function public.set_item_actual_costs(uuid, numeric, numeric) from public, anon;
revoke execute on function public.close_batch(uuid) from public, anon;
revoke execute on function public.record_payment(uuid, numeric, text, text, timestamptz, text, text, jsonb) from public, anon;
revoke execute on function public.cancel_payment(uuid, text) from public, anon;
revoke execute on function public.refresh_order_status(uuid) from public, anon;
revoke execute on function public.admin_list_users() from public, anon;

grant execute on function public.search_variants(text, int) to authenticated, service_role;
grant execute on function public._insert_order_items(uuid, jsonb) to authenticated, service_role;
grant execute on function public.create_sales_order(uuid, uuid, date, text, numeric, text, jsonb) to authenticated, service_role;
grant execute on function public.add_order_items(uuid, jsonb) to authenticated, service_role;
grant execute on function public.set_order_items_status(uuid[], text, text) to authenticated, service_role;
grant execute on function public.create_purchase(uuid, date, text, jsonb) to authenticated, service_role;
grant execute on function public.cancel_purchase(uuid, text) to authenticated, service_role;
grant execute on function public.quote_order_items(jsonb) to authenticated, service_role;
grant execute on function public.respond_quote(uuid[], boolean, text) to authenticated, service_role;
grant execute on function public.assign_items_to_batch(uuid[], uuid) to authenticated, service_role;
grant execute on function public.create_batch(text, uuid, text) to authenticated, service_role;
grant execute on function public.recalculate_batch(uuid) to authenticated, service_role;
grant execute on function public.set_item_actual_costs(uuid, numeric, numeric) to authenticated, service_role;
grant execute on function public.close_batch(uuid) to authenticated, service_role;
grant execute on function public.record_payment(uuid, numeric, text, text, timestamptz, text, text, jsonb) to authenticated, service_role;
grant execute on function public.cancel_payment(uuid, text) to authenticated, service_role;
grant execute on function public.refresh_order_status(uuid) to authenticated, service_role;
grant execute on function public.admin_list_users() to authenticated, service_role;
