-- =============================================================================
-- 20261209000300 · Giai đoạn 1 — view (phần 3/3). Hợp đồng: docs/contracts/phase1.md §1.4.
-- Mọi view security_invoker = true: RLS của người gọi được áp dụng
-- (thiếu finance.view_cost → cột giá vốn / ước tính NULL; thiếu finance.view_profit → LN NULL).
-- =============================================================================

-- Chi tiết dòng đơn: mọi cột của v_order_item_financials + thông tin hiển thị.
create view public.v_order_item_details
with (security_invoker = true)
as
select
  f.*,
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
  cu.code          as customer_code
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
  'Dòng đơn + tài chính + tên sản phẩm / khách / đợt / người bán. Dùng cho danh sách và báo cáo.';

-- Chờ báo giá: dòng đã mua (PURCHASED trở đi, chưa giao), chưa báo giá hoặc khách từ chối.
create view public.v_quote_queue
with (security_invoker = true)
as
select
  d.*,
  (current_date - d.purchase_date) as days_since_purchase
from public.v_order_item_details d
where d.status in ('PURCHASED', 'PACKED', 'SHIPPED', 'ARRIVED_VN')
  and d.price_status in ('NOT_PRICED', 'REJECTED');

-- Chờ khách phản hồi: dòng Đã báo giá, số ngày đã chờ, quá hạn nhắc (quote_reminder_days).
create view public.v_quote_waiting
with (security_invoker = true)
as
select
  d.*,
  floor(extract(epoch from (now() - d.quoted_at)) / 86400)::int as days_waiting,
  coalesce(
    floor(extract(epoch from (now() - d.quoted_at)) / 86400)
      >= coalesce(public.setting_numeric('quote_reminder_days'), 3),
    false) as is_overdue
from public.v_order_item_details d
where d.price_status = 'QUOTED'
  and d.status not in ('CANCELLED', 'RETURNED');

-- Công nợ theo khách (PLAN §3.9): công nợ = Σ giá dòng đã giao − Σ đã thanh toán.
create view public.v_customer_balance
with (security_invoker = true)
as
with items as (
  select
    so.customer_id,
    coalesce(sum(oi.qty * oi.unit_price_vnd)
             filter (where oi.status not in ('CANCELLED', 'RETURNED')), 0) as ordered_vnd,
    coalesce(sum(oi.qty * oi.unit_price_vnd)
             filter (where oi.status in ('DELIVERED', 'COMPLETED')), 0) as delivered_vnd
  from public.order_items oi
  join public.sales_orders so on so.id = oi.sales_order_id
  where oi.price_status = 'ACCEPTED'
  group by so.customer_id
),
paid as (
  select
    p.customer_id,
    sum(case when p.kind = 'refund' then -p.amount_vnd else p.amount_vnd end) as paid_vnd
  from public.payments p
  where p.status = 'POSTED'
  group by p.customer_id
),
orders as (
  select so.customer_id, count(*) as order_count
  from public.sales_orders so
  where so.status <> 'CANCELLED'
  group by so.customer_id
)
select
  c.id as customer_id,
  c.code,
  c.name,
  coalesce(i.ordered_vnd, 0) as ordered_vnd,
  coalesce(i.delivered_vnd, 0) as delivered_vnd,
  coalesce(pd.paid_vnd, 0) as paid_vnd,
  coalesce(i.delivered_vnd, 0) - coalesce(pd.paid_vnd, 0) as balance_vnd,
  coalesce(o.order_count, 0)::int as order_count
from public.customers c
left join items i on i.customer_id = c.id
left join paid pd on pd.customer_id = c.id
left join orders o on o.customer_id = c.id;

-- Chất lượng dữ liệu: dòng chưa huỷ, không bị từ chối, còn thiếu dữ liệu để tính lợi nhuận.
create view public.v_data_quality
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
      case when d.unit_price_vnd is null then 'no_price' end,
      case when d.price_status <> 'ACCEPTED' then 'not_accepted' end,
      case when d.unit_shipping_vnd is null then 'no_actual_shipping' end,
      case when d.unit_packing_vnd is null then 'no_actual_packing' end,
      case when d.needs_review then 'needs_review' end
    ], null) as issues
  from public.v_order_item_details d
  where d.status <> 'CANCELLED'
    and d.price_status <> 'REJECTED'
) q
where cardinality(q.issues) > 0;

-- Báo cáo theo đợt: giữ nguyên cột cũ, thêm cân tính cước và cước ở cuối.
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
  sum(f.total_cost_vnd) filter (where f.is_complete) as total_cost_vnd,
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
  b.tracking_no
from public.batches b
left join public.v_order_item_financials f on f.batch_id = b.id
group by b.id;
