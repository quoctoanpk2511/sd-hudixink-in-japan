-- =============================================================================
-- Báo giá (Quotation) là chứng từ riêng, đứng đầu quy trình:
--   Quotation → Sales Order → Purchase Order → Shipment → Delivery → Incoming Payment.
-- Khách đồng ý thì convert_quotation sinh đơn bán, mục mang sẵn giá đã đồng ý (ACCEPTED).
-- Vẫn tạo thẳng đơn bán không qua báo giá được (giá chốt sau khi mua như trước).
-- Mọi thao tác ghi đi qua RPC; authenticated chỉ có quyền SELECT.
-- Giá bán và giá vốn dự kiến khoá theo cột, đọc qua v_quotation_items.
-- =============================================================================

insert into public.number_range_objects (object, prefix, pad, yearly, description) values
  ('quotation', 'QT', 4, true, 'Báo giá');

create table public.quotations (
  id             uuid primary key default gen_random_uuid(),
  qt_number      text not null unique,
  customer_id    uuid not null references public.customers (id),
  quote_date     date not null,
  valid_until    date,
  channel        text not null default 'zalo' check (channel in ('zalo', 'facebook', 'direct', 'other')),
  deposit_pct    numeric(5, 2) not null default 0 check (deposit_pct between 0 and 100),
  owner_id       uuid references public.profiles (id),
  created_by     uuid references public.profiles (id),
  status         text not null default 'DRAFT'
    check (status in ('DRAFT', 'SENT', 'CONVERTED', 'REJECTED', 'CANCELLED')),
  sales_order_id uuid references public.sales_orders (id) on delete set null,
  status_note    text,
  status_at      timestamptz,
  status_by      uuid references public.profiles (id),
  note           text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint quotations_valid_until_check check (valid_until is null or valid_until >= quote_date)
);
create index quotations_customer_idx on public.quotations (customer_id, quote_date desc);
create index quotations_sales_order_idx on public.quotations (sales_order_id);

create trigger a_assign_number before insert or update on public.quotations
  for each row execute function public.assign_document_number('qt_number', 'quotation');
create trigger quotations_set_updated_at before update on public.quotations
  for each row execute function public.set_updated_at();
create trigger quotations_audit after insert or update or delete on public.quotations
  for each row execute function public.audit_trigger();

create table public.quotation_items (
  id                uuid primary key default gen_random_uuid(),
  quotation_id      uuid not null references public.quotations (id) on delete cascade,
  line_no           int not null check (line_no > 0),
  requested_text    text not null,
  variant_id        uuid references public.product_variants (id),
  qty               numeric(10, 2) not null default 1 check (qty > 0),
  est_unit_cost_jpy numeric(12, 0) check (est_unit_cost_jpy >= 0),
  unit_price_vnd    numeric(14, 0) check (unit_price_vnd >= 0),
  -- NULL = khách chưa trả lời; đặt khi chuyển thành đơn bán.
  accepted          boolean,
  note              text,
  unique (quotation_id, line_no)
);
comment on column public.quotation_items.est_unit_cost_jpy is 'Giá vốn dự kiến lúc báo giá (chưa mua).';

alter table public.quotations enable row level security;
alter table public.quotation_items enable row level security;

create policy quotations_select on public.quotations
  for select to authenticated using ((select public.has_permission('order.read')));
create policy quotation_items_select on public.quotation_items
  for select to authenticated using ((select public.has_permission('order.read')));

revoke all on public.quotations, public.quotation_items from anon, authenticated;
grant select on public.quotations to authenticated;
grant select (id, quotation_id, line_no, requested_text, variant_id, qty, accepted, note)
  on public.quotation_items to authenticated;
grant all on public.quotations, public.quotation_items to service_role;

create view public.v_quotation_items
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
        then qi.est_unit_cost_jpy end)::numeric(12, 0) as est_unit_cost_jpy
from public.quotation_items qi
left join public.product_variants pv on pv.id = qi.variant_id
left join public.products p on p.id = pv.product_id
where (select public.has_permission('order.read'));

comment on view public.v_quotation_items is
  'Mục báo giá + giá (NULL khi thiếu finance.view_price / finance.view_cost). Chạy với quyền chủ sở hữu: '
  'khi đổi RLS quotation_items_select phải sửa WHERE ở đây theo.';

create view public.v_quotation_summary
with (security_invoker = true)
as
select
  q.id, q.qt_number, q.customer_id, cu.name as customer_name, q.quote_date, q.valid_until, q.status,
  q.owner_id, pr.full_name as owner_name, q.sales_order_id, so.so_number,
  i.line_count, i.total_vnd
from public.quotations q
join public.customers cu on cu.id = q.customer_id
left join public.profiles pr on pr.id = q.owner_id
left join public.sales_orders so on so.id = q.sales_order_id
left join lateral (
  select count(*)::int as line_count, sum(v.qty * v.unit_price_vnd)::numeric(14, 0) as total_vnd
  from public.v_quotation_items v where v.quotation_id = q.id
) i on true;

revoke all on public.v_quotation_items, public.v_quotation_summary from public, anon, authenticated;
grant select on public.v_quotation_items, public.v_quotation_summary to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Gợi ý giá khi báo giá: theo công thức PLAN §3.8 với giá vốn dự kiến
-- -----------------------------------------------------------------------------

create function public.quotation_price_hint(p_customer_id uuid, p_variant_id uuid, p_cost_jpy numeric default null)
returns table (ref_cost_jpy numeric, suggested_unit_price_vnd numeric, last_price_vnd numeric)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_fx     numeric := public.current_fx_rate();
  v_rate   numeric;
  v_cur    text;
  v_weight int;
  v_ref    numeric;
  v_last   numeric;
  v_markup numeric;
  v_cost   numeric;
  v_ship   numeric;
  v_can_cost  boolean := public.has_permission('finance.view_cost');
  v_can_price boolean := public.has_permission('finance.view_price');
begin
  perform public.require_permission('quote.write');

  select pv.weight_g, pv.ref_cost_jpy, pv.last_price_vnd, p.markup_pct
  into v_weight, v_ref, v_last, v_markup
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

  v_ship := case when v_weight is not null and v_rate is not null
    then round(v_weight / 1000.0 * v_rate * case when v_cur = 'JPY' then v_fx else 1 end) end;
  v_cost := case when v_can_cost then coalesce(p_cost_jpy, v_ref) end;

  ref_cost_jpy := case when v_can_cost then v_ref end;
  last_price_vnd := case when v_can_price then v_last end;
  suggested_unit_price_vnd := case when v_can_price and v_cost is not null
    then public.suggested_unit_price(
      v_cost, v_fx, v_ship, coalesce(public.setting_numeric('default_packing_per_unit_vnd'), 10000),
      v_markup, coalesce(public.setting_numeric('price_rounding_vnd'), 5000)) end;
  return next;
end;
$$;

-- -----------------------------------------------------------------------------
-- Tạo / sửa báo giá. p_id NULL = tạo mới. Sửa thì thay toàn bộ các mục và về DRAFT.
-- p_items: [{requested_text, variant_id?, qty, est_unit_cost_jpy?, unit_price_vnd?, note?}]
-- -----------------------------------------------------------------------------

create function public.save_quotation(
  p_id          uuid,
  p_customer_id uuid,
  p_owner_id    uuid,
  p_quote_date  date,
  p_valid_until date,
  p_channel     text,
  p_deposit_pct numeric,
  p_note        text,
  p_items       jsonb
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
    if v_cost < 0 or v_cost <> trunc(v_cost) then
      raise exception 'Dòng %: đơn giá JPY phải là số nguyên ≥ 0', v_idx;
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
      quotation_id, line_no, requested_text, variant_id, qty, est_unit_cost_jpy, unit_price_vnd, note)
    values (v_id, v_idx, v_text, v_variant, v_qty, v_cost, v_price, nullif(btrim(v_item ->> 'note'), ''));
  end loop;

  return v_id;
end;
$$;

-- -----------------------------------------------------------------------------
-- Đổi trạng thái: gửi khách, khách từ chối, huỷ, mở lại
-- -----------------------------------------------------------------------------

create function public.set_quotation_status(p_id uuid, p_status text, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cur text;
begin
  if p_status is null or p_status not in ('DRAFT', 'SENT', 'REJECTED', 'CANCELLED') then
    raise exception 'Trạng thái báo giá không hợp lệ';
  end if;
  perform public.require_permission(case when p_status = 'REJECTED' then 'quote.accept' else 'quote.write' end);
  select q.status into v_cur from public.quotations q where q.id = p_id for update;
  if not found then
    raise exception 'Không tìm thấy báo giá';
  end if;
  if not ((v_cur = 'DRAFT' and p_status in ('SENT', 'REJECTED', 'CANCELLED'))
       or (v_cur = 'SENT' and p_status in ('DRAFT', 'REJECTED', 'CANCELLED'))
       or (v_cur = 'REJECTED' and p_status in ('DRAFT', 'CANCELLED'))) then
    raise exception 'Báo giá đang ở trạng thái không đổi được như vậy';
  end if;
  if p_status = 'SENT' and exists (
    select 1 from public.quotation_items qi where qi.quotation_id = p_id and qi.unit_price_vnd is null) then
    raise exception 'Còn mục chưa có giá bán, chưa gửi báo giá được';
  end if;
  update public.quotations set
    status = p_status, status_note = nullif(btrim(p_note), ''), status_at = now(), status_by = (select auth.uid())
  where id = p_id;
end;
$$;

-- -----------------------------------------------------------------------------
-- Khách đồng ý → đơn bán. p_item_ids NULL = mọi mục; ngược lại chỉ các mục khách lấy.
-- -----------------------------------------------------------------------------

create function public.convert_quotation(p_id uuid, p_item_ids uuid[] default null, p_note text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  q        public.quotations%rowtype;
  v_uid    uuid := (select auth.uid());
  v_order  uuid := gen_random_uuid();
  v_note   text := nullif(btrim(p_note), '');
  v_owner  uuid;
  v_bad    int;
begin
  perform public.require_permission('quote.accept');
  perform public.require_permission('order.create');
  select * into q from public.quotations where id = p_id for update;
  if not found then
    raise exception 'Không tìm thấy báo giá';
  end if;
  if q.status not in ('DRAFT', 'SENT') then
    raise exception 'Báo giá đã kết thúc, không tạo đơn được';
  end if;

  update public.quotation_items set accepted = (p_item_ids is null or id = any (p_item_ids))
  where quotation_id = p_id;
  if not exists (select 1 from public.quotation_items qi where qi.quotation_id = p_id and qi.accepted) then
    raise exception 'Chọn ít nhất một mục khách đồng ý mua';
  end if;
  select qi.line_no into v_bad from public.quotation_items qi
  where qi.quotation_id = p_id and qi.accepted and qi.variant_id is null order by qi.line_no limit 1;
  if v_bad is not null then
    raise exception 'Mục % của báo giá chưa khớp sản phẩm; hãy sửa báo giá trước khi tạo đơn', v_bad;
  end if;
  select qi.line_no into v_bad from public.quotation_items qi
  where qi.quotation_id = p_id and qi.accepted and qi.unit_price_vnd is null order by qi.line_no limit 1;
  if v_bad is not null then
    raise exception 'Mục % của báo giá chưa có giá bán; hãy sửa báo giá trước khi tạo đơn', v_bad;
  end if;

  select p.id into v_owner from public.profiles p where p.id = q.owner_id and p.is_active;

  insert into public.sales_orders (id, customer_id, order_date, channel, deposit_pct, note, owner_id)
  values (v_order, q.customer_id, (now() at time zone 'Asia/Ho_Chi_Minh')::date, q.channel, q.deposit_pct,
          q.note, coalesce(v_owner, v_uid));

  perform pg_catalog.set_config('app.trusted_write', 'on', true);
  insert into public.order_items (
    sales_order_id, line_no, requested_text, variant_id, qty, status, price_status, unit_price_vnd,
    quoted_at, quoted_by, accepted_at, accepted_by, accept_note, note)
  select v_order, (row_number() over (order by qi.line_no))::int, qi.requested_text, qi.variant_id, qi.qty,
         'CONFIRMED', 'ACCEPTED', qi.unit_price_vnd,
         coalesce(q.status_at, q.created_at), coalesce(q.status_by, q.created_by), now(), v_uid, v_note, qi.note
  from public.quotation_items qi
  where qi.quotation_id = p_id and qi.accepted;
  perform pg_catalog.set_config('app.trusted_write', 'off', true);

  update public.product_variants pv set last_price_vnd = qi.unit_price_vnd
  from public.quotation_items qi
  where qi.quotation_id = p_id and qi.accepted and pv.id = qi.variant_id;

  update public.quotations set
    status = 'CONVERTED', sales_order_id = v_order, status_note = v_note, status_at = now(), status_by = v_uid
  where id = p_id;
  return v_order;
end;
$$;

-- -----------------------------------------------------------------------------
-- Mở lại giá khách đã đồng ý (giá vốn thực tế cao hơn dự kiến): mục về Chưa báo giá,
-- hiện lại ở Chờ báo giá. Mặc định giá đã đồng ý được giữ nguyên.
-- -----------------------------------------------------------------------------

create function public.reopen_item_price(p_item_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text;
  v_pstat  text;
begin
  perform public.require_permission('quote.write');
  select oi.status, oi.price_status into v_status, v_pstat
  from public.order_items oi where oi.id = p_item_id for update;
  if not found then
    raise exception 'Không tìm thấy dòng đơn hàng';
  end if;
  if v_pstat <> 'ACCEPTED' or v_status not in ('PURCHASED', 'PACKED', 'SHIPPED', 'ARRIVED_VN') then
    raise exception 'Chỉ báo giá lại được mục khách đã đồng ý, đã mua và chưa giao';
  end if;
  perform pg_catalog.set_config('app.trusted_write', 'on', true);
  update public.order_items set price_status = 'NOT_PRICED' where id = p_item_id;
  perform pg_catalog.set_config('app.trusted_write', 'off', true);
end;
$$;

revoke execute on function
  public.quotation_price_hint(uuid, uuid, numeric),
  public.save_quotation(uuid, uuid, uuid, date, date, text, numeric, text, jsonb),
  public.set_quotation_status(uuid, text, text),
  public.convert_quotation(uuid, uuid[], text),
  public.reopen_item_price(uuid)
from public, anon;
grant execute on function
  public.quotation_price_hint(uuid, uuid, numeric),
  public.save_quotation(uuid, uuid, uuid, date, date, text, numeric, text, jsonb),
  public.set_quotation_status(uuid, text, text),
  public.convert_quotation(uuid, uuid[], text),
  public.reopen_item_price(uuid)
to authenticated, service_role;
