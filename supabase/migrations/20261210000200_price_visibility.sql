-- =============================================================================
-- 20261210000200 · Quyền xem giá bán (quyết định chủ hệ thống 2026-12-09)
--
-- A. admin_vn được xem lợi nhuận: cấp finance.view_profit + report.profit (idempotent).
-- B. Quyền mới finance.view_price "Xem giá bán đã báo khách và doanh thu", cấp cho 3 vai trò
--    hệ thống. Super Admin bật / tắt trên ma trận vai trò × quyền (/admin/roles).
--    Thực thi ở tầng DB (ẩn trên UI là chưa đủ):
--    - order_items.unit_price_vnd, product_variants.last_price_vnd: authenticated KHÔNG còn
--      SELECT cột (quyền theo cột, giống ref_cost_jpy ở 20261209000500). Không ai đọc thẳng
--      được, kể cả Super Admin; đọc qua v_order_item_prices / v_variant_prices.
--    - Hai view trên là view chủ sở hữu (security_invoker = false) để đọc được cột đã thu hồi;
--      tự lọc dòng theo quyền đọc của bảng nguồn (order.read / product.read) và trả giá NULL
--      khi thiếu finance.view_price. Chỉ cấp SELECT (không cho ghi qua view).
--    - Các view tài chính / công nợ đọc giá qua v_order_item_prices: giá bán, thành tiền,
--      doanh thu, tổng đã báo giá, cọc yêu cầu, công nợ = NULL khi thiếu finance.view_price.
--      Lợi nhuận / biên LN cần cả finance.view_profit và finance.view_price.
--    - Lịch sử dòng đơn: bản ghi field = 'unit_price_vnd' chỉ hiện khi có finance.view_price.
--    - last_price_vnd do trigger (security definer) cập nhật khi dòng chuyển ACCEPTED;
--      respond_quote (security invoker) không còn đọc cột giá.
-- Ghi giá (quote.write) không đổi: người có quote.write mà thiếu view_price vẫn báo giá được
-- nhưng không đọc lại được giá đã đặt.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- A. Admin VN xem lợi nhuận
-- -----------------------------------------------------------------------------

insert into public.role_permissions (role_id, permission_code)
select r.id, p.code
from public.roles r
cross join (values ('finance.view_profit'), ('report.profit')) as p(code)
where r.code = 'admin_vn'
on conflict do nothing;

-- -----------------------------------------------------------------------------
-- B1. Quyền mới finance.view_price
-- super_admin vẫn có mọi quyền qua is_super_admin() (current_permissions() hợp toàn bộ bảng
-- permissions); gán tường minh để ma trận vai trò hiển thị đúng.
-- -----------------------------------------------------------------------------

insert into public.permissions (code, module, description) values
  ('finance.view_price', 'finance', 'Xem giá bán đã báo khách và doanh thu')
on conflict (code) do nothing;

insert into public.role_permissions (role_id, permission_code)
select r.id, 'finance.view_price'
from public.roles r
where r.code in ('super_admin', 'admin_jp', 'admin_vn')
on conflict do nothing;

-- -----------------------------------------------------------------------------
-- B2. Quyền theo cột
-- -----------------------------------------------------------------------------

revoke select on public.order_items from anon, authenticated;
grant select (
  id, sales_order_id, line_no, requested_text, variant_id, qty, status, price_status,
  quoted_at, quoted_by, accepted_at, accepted_by, accept_note, batch_id,
  needs_review, review_reason, note, created_at, updated_at
) on public.order_items to authenticated;

revoke select on public.product_variants from anon, authenticated;
grant select (id, product_id, variant_sku, label, jan_code, weight_g, is_active, created_at, updated_at)
  on public.product_variants to authenticated;

-- -----------------------------------------------------------------------------
-- B3. View giá (chủ sở hữu đọc cột; tự lọc theo quyền của người gọi)
-- -----------------------------------------------------------------------------

create view public.v_order_item_prices
with (security_invoker = false, security_barrier = true)
as
select
  oi.id as order_item_id,
  oi.sales_order_id,
  (oi.unit_price_vnd is not null) as has_price,
  (case when (select public.has_permission('finance.view_price'))
        then oi.unit_price_vnd end)::numeric(14, 0) as unit_price_vnd
from public.order_items oi
where (select public.has_permission('order.read'));

comment on view public.v_order_item_prices is
  'Giá bán từng dòng đơn. Dòng: như RLS order_items (order.read). unit_price_vnd = NULL khi thiếu '
  'finance.view_price; has_price cho biết dòng đã có giá (không lộ số tiền). '
  'Chạy với quyền chủ sở hữu (bỏ qua RLS): khi thu hẹp RLS order_items (ví dụ order.view_own) '
  'phải sửa mệnh đề WHERE ở đây theo.';

create view public.v_variant_prices
with (security_invoker = false, security_barrier = true)
as
select
  v.id as variant_id,
  v.product_id,
  (case when (select public.has_permission('finance.view_price'))
        then v.last_price_vnd end)::numeric(14, 0) as last_price_vnd
from public.product_variants v
where (select public.has_permission('product.read'));

comment on view public.v_variant_prices is
  'Giá bán gần nhất của biến thể. Dòng: như RLS product_variants (product.read). '
  'last_price_vnd = NULL khi thiếu finance.view_price. '
  'Chạy với quyền chủ sở hữu (bỏ qua RLS): khi thu hẹp RLS product_variants phải sửa WHERE ở đây theo.';

-- Chỉ đọc: view đơn giản tự cập nhật được và chạy với quyền chủ sở hữu, nên thu hồi mọi quyền ghi.
revoke all on public.v_order_item_prices, public.v_variant_prices from public, anon, authenticated;
grant select on public.v_order_item_prices, public.v_variant_prices to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- B4. last_price_vnd: trigger thay cho câu UPDATE trong respond_quote
-- -----------------------------------------------------------------------------

create or replace function public.set_variant_last_price()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.variant_id is not null and new.unit_price_vnd is not null then
    update public.product_variants
    set last_price_vnd = new.unit_price_vnd
    where id = new.variant_id;
  end if;
  return null;
end;
$$;

revoke execute on function public.set_variant_last_price() from public, anon, authenticated;

create trigger order_items_set_last_price
  after update of price_status on public.order_items
  for each row
  when (new.price_status = 'ACCEPTED' and old.price_status is distinct from 'ACCEPTED')
  execute function public.set_variant_last_price();

-- Như bản 20261209000200, bỏ khối cập nhật last_price_vnd (đã chuyển sang trigger).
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

  return v_count;
end;
$$;

-- -----------------------------------------------------------------------------
-- B5. Lịch sử dòng đơn: thay đổi giá bán chỉ hiện khi có finance.view_price
-- -----------------------------------------------------------------------------

drop policy order_item_history_select on public.order_item_history;
create policy order_item_history_select on public.order_item_history
  for select to authenticated
  using (
    (select public.has_permission('order.read'))
    and (field <> 'unit_price_vnd' or (select public.has_permission('finance.view_price')))
  );

-- -----------------------------------------------------------------------------
-- B6. View tài chính — định nghĩa mới nhất (20261209000400) + giá qua v_order_item_prices.
-- Giữ nguyên tên / thứ tự / kiểu cột. is_complete dùng has_price (không phụ thuộc quyền xem).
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
    pr.unit_price_vnd,
    coalesce(pr.has_price, false) as has_price,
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
  left join public.v_order_item_prices pr on pr.order_item_id = oi.id
  left join public.order_item_costs c on c.order_item_id = oi.id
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
  end as margin
from calc;

comment on view public.v_order_item_financials is
  'Doanh thu / chi phí / lợi nhuận từng dòng đơn. Dòng thiếu dữ liệu không bị ước đoán (is_complete = false). '
  'unit_price_vnd / line_amount_vnd / revenue_vnd = NULL khi thiếu finance.view_price; '
  'total_cost_vnd = NULL khi thiếu finance.view_profit; gross_profit_vnd / margin cần cả hai.';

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
  case
    when (select public.has_permission('finance.view_price'))
    then coalesce(sum(f.revenue_vnd), 0)
  end as revenue_vnd,
  case
    when (select public.has_permission('finance.view_price'))
    then coalesce(sum(f.line_amount_vnd) filter (where f.price_status = 'QUOTED'
                                                  and f.status not in ('CANCELLED', 'RETURNED')), 0)
  end as expected_revenue_vnd,
  case
    when (select public.has_permission('finance.view_profit'))
    then sum(f.total_cost_vnd) filter (where f.is_complete)
  end as total_cost_vnd,
  case
    when (select public.has_permission('finance.view_profit'))
         and (select public.has_permission('finance.view_price'))
    then sum(f.gross_profit_vnd) filter (where f.is_complete)
  end as gross_profit_vnd,
  case
    when (select public.has_permission('finance.view_profit'))
         and (select public.has_permission('finance.view_price'))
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

-- Tổng đơn / cọc yêu cầu / cọc còn thiếu = NULL khi thiếu finance.view_price.
-- deposit_received_vnd vẫn theo RLS payments (payment.read).
create or replace view public.v_sales_order_summary
with (security_invoker = true)
as
select
  s.*,
  case
    when s.deposit_required_vnd is not null
    then greatest(s.deposit_required_vnd - s.deposit_received_vnd, 0)
  end as deposit_shortfall_vnd
from (
  select
    so.id,
    so.so_number,
    so.customer_id,
    cu.name as customer_name,
    so.order_date,
    so.status,
    so.deposit_pct,
    case
      when (select public.has_permission('finance.view_price'))
      then coalesce(sum(oi.qty * pr.unit_price_vnd)
                    filter (where oi.price_status in ('QUOTED', 'ACCEPTED')
                              and oi.status not in ('CANCELLED', 'RETURNED')), 0)
    end as quoted_total_vnd,
    case
      when (select public.has_permission('finance.view_price'))
      then round(coalesce(sum(oi.qty * pr.unit_price_vnd)
                          filter (where oi.price_status in ('QUOTED', 'ACCEPTED')
                                    and oi.status not in ('CANCELLED', 'RETURNED')), 0) * so.deposit_pct / 100)
    end as deposit_required_vnd,
    (select coalesce(sum(pa.amount_vnd), 0)
       from public.payment_allocations pa
       join public.payments p on p.id = pa.payment_id
      where pa.sales_order_id = so.id and p.kind = 'deposit' and p.status = 'POSTED') as deposit_received_vnd,
    count(oi.id) as line_count,
    count(oi.id) filter (where oi.needs_review) as needs_review_count
  from public.sales_orders so
  join public.customers cu on cu.id = so.customer_id
  left join public.order_items oi on oi.sales_order_id = so.id
  left join public.v_order_item_prices pr on pr.order_item_id = oi.id
  group by so.id, cu.name
) s;

-- Chất lượng dữ liệu (20261209000300): 'no_price' dựa trên has_price, không phụ thuộc quyền xem giá.
create or replace view public.v_data_quality
with (security_invoker = true)
as
select *
from (
  select
    d.id,
    d.sales_order_id,
    d.so_number,
    d.customer_id,
    d.customer_name,
    d.line_no,
    d.requested_text,
    d.variant_id,
    d.product_name,
    d.variant_label,
    d.qty,
    d.status,
    d.price_status,
    d.batch_id,
    d.batch_code,
    d.needs_review,
    d.review_reason,
    array_remove(array[
      case when d.variant_id is null then 'no_variant' end,
      case when d.unit_cost_jpy is null or d.fx_rate_jpy_vnd is null then 'no_cost' end,
      case when not coalesce(pp.has_price, false) then 'no_price' end,
      case when d.price_status <> 'ACCEPTED' then 'not_accepted' end,
      case when d.unit_shipping_vnd is null then 'no_actual_shipping' end,
      case when d.unit_packing_vnd is null then 'no_actual_packing' end,
      case when d.needs_review then 'needs_review' end
    ], null) as issues
  from public.v_order_item_details d
  left join public.v_order_item_prices pp on pp.order_item_id = d.id
  where d.status <> 'CANCELLED'
    and d.price_status <> 'REJECTED'
) q
where cardinality(q.issues) > 0;

-- -----------------------------------------------------------------------------
-- B7. Công nợ — định nghĩa mới nhất (20261210000100) + giá qua v_order_item_prices.
-- v_customer_balance: ordered / delivered / balance = NULL khi thiếu finance.view_price
-- (trước đây lộ qua order.read dù thiếu payment.read). paid_vnd vẫn theo RLS payments.
-- v_customer_ledger: vẫn cần payment.read; debit_vnd của dòng giao = NULL khi thiếu view_price.
-- -----------------------------------------------------------------------------

create or replace view public.v_customer_ledger
with (security_invoker = true)
as
with delivered_at as (
  select h.order_item_id, min(h.changed_at) as delivered_at
  from public.order_item_history h
  where h.field = 'status' and h.new_value = 'DELIVERED'
  group by h.order_item_id
),
deliveries as (
  select
    so.customer_id,
    coalesce(d.delivered_at, oi.updated_at) as entry_at,
    'delivery'::text as kind,
    oi.id as ref_id,
    so.id as sales_order_id,
    so.so_number,
    oi.line_no,
    coalesce(
      p.name_vi || coalesce(' · ' || nullif(pv.label, 'Mặc định'), ''),
      oi.requested_text) as description,
    oi.qty,
    (oi.qty * pr.unit_price_vnd)::numeric(14, 0) as debit_vnd,
    0::numeric(14, 0) as credit_vnd,
    null::text as method
  from public.order_items oi
  join public.sales_orders so on so.id = oi.sales_order_id
  left join public.v_order_item_prices pr on pr.order_item_id = oi.id
  left join delivered_at d on d.order_item_id = oi.id
  left join public.product_variants pv on pv.id = oi.variant_id
  left join public.products p on p.id = pv.product_id
  where oi.price_status = 'ACCEPTED'
    and oi.status in ('DELIVERED', 'COMPLETED')
),
payments as (
  select
    pm.customer_id,
    pm.paid_at as entry_at,
    pm.kind,
    pm.id as ref_id,
    so.id as sales_order_id,
    so.so_number,
    null::int as line_no,
    coalesce(
      nullif(concat_ws(' · ', nullif(btrim(pm.reference), ''), nullif(btrim(pm.note), '')), ''),
      case pm.method
        when 'cash' then 'Tiền mặt'
        when 'bank_transfer' then 'Chuyển khoản'
        when 'momo' then 'MoMo'
        else 'Khác'
      end) as description,
    null::numeric(10, 2) as qty,
    (case when pm.kind = 'refund' then pm.amount_vnd else 0 end)::numeric(14, 0) as debit_vnd,
    (case when pm.kind = 'refund' then 0 else pm.amount_vnd end)::numeric(14, 0) as credit_vnd,
    pm.method
  from public.payments pm
  left join lateral (
    select count(*) as n, (array_agg(pa.sales_order_id))[1] as sales_order_id
    from public.payment_allocations pa
    where pa.payment_id = pm.id
  ) a on true
  left join public.sales_orders so on so.id = a.sales_order_id and a.n = 1
  where pm.status = 'POSTED'
)
select e.*
from (
  select * from deliveries
  union all
  select * from payments
) e
where (select public.has_permission('payment.read'));

create or replace view public.v_customer_balance
with (security_invoker = true)
as
with items as (
  select
    so.customer_id,
    coalesce(sum(oi.qty * pr.unit_price_vnd)
             filter (where oi.status not in ('CANCELLED', 'RETURNED')), 0) as ordered_vnd,
    coalesce(sum(oi.qty * pr.unit_price_vnd)
             filter (where oi.status in ('DELIVERED', 'COMPLETED')), 0) as delivered_vnd
  from public.order_items oi
  join public.sales_orders so on so.id = oi.sales_order_id
  left join public.v_order_item_prices pr on pr.order_item_id = oi.id
  where oi.price_status = 'ACCEPTED'
  group by so.customer_id
),
paid as (
  select
    p.customer_id,
    sum(case when p.kind = 'refund' then -p.amount_vnd else p.amount_vnd end) as paid_vnd,
    max(p.paid_at) filter (where p.kind <> 'refund') as last_payment_at
  from public.payments p
  where p.status = 'POSTED'
  group by p.customer_id
),
orders as (
  select so.customer_id, count(*) as order_count
  from public.sales_orders so
  where so.status <> 'CANCELLED'
  group by so.customer_id
),
delivered_at as (
  select h.order_item_id, min(h.changed_at) as delivered_at
  from public.order_item_history h
  where h.field = 'status' and h.new_value = 'DELIVERED'
  group by h.order_item_id
),
delivery_events as (
  select
    so.customer_id,
    oi.id,
    coalesce(d.delivered_at, oi.updated_at) as entry_at,
    oi.qty * pr.unit_price_vnd as amount_vnd
  from public.order_items oi
  join public.sales_orders so on so.id = oi.sales_order_id
  left join public.v_order_item_prices pr on pr.order_item_id = oi.id
  left join delivered_at d on d.order_item_id = oi.id
  where oi.price_status = 'ACCEPTED'
    and oi.status in ('DELIVERED', 'COMPLETED')
),
delivery_fifo as (
  select
    e.customer_id,
    e.entry_at,
    sum(e.amount_vnd) over (
      partition by e.customer_id order by e.entry_at, e.id
      rows between unbounded preceding and current row) as cumulative_vnd
  from delivery_events e
),
deliveries as (
  select
    f.customer_id,
    max(f.entry_at) as last_delivery_at,
    min(f.entry_at) filter (where f.cumulative_vnd > coalesce(pd.paid_vnd, 0)) as oldest_unpaid_delivery_at
  from delivery_fifo f
  left join paid pd on pd.customer_id = f.customer_id
  group by f.customer_id
),
perm as (
  select
    (select public.has_permission('finance.view_price')) as can_price,
    -- Công nợ = đã giao − đã trả; thiếu payment.read thì paid bị RLS ép về 0, số dư sẽ sai → NULL.
    (select public.has_permission('finance.view_price')) and (select public.has_permission('payment.read')) as can_balance
)
select
  c.id as customer_id,
  c.code,
  c.name,
  case when perm.can_price then coalesce(i.ordered_vnd, 0) end as ordered_vnd,
  case when perm.can_price then coalesce(i.delivered_vnd, 0) end as delivered_vnd,
  coalesce(pd.paid_vnd, 0) as paid_vnd,
  case when perm.can_balance then coalesce(i.delivered_vnd, 0) - coalesce(pd.paid_vnd, 0) end as balance_vnd,
  coalesce(o.order_count, 0)::int as order_count,
  pd.last_payment_at,
  dv.last_delivery_at,
  case when perm.can_balance then dv.oldest_unpaid_delivery_at end as oldest_unpaid_delivery_at
from public.customers c
cross join perm
left join items i on i.customer_id = c.id
left join paid pd on pd.customer_id = c.id
left join orders o on o.customer_id = c.id
left join deliveries dv on dv.customer_id = c.id;
