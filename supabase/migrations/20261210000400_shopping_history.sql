-- =============================================================================
-- 20261210000400 · Lịch sử mua theo (biến thể, người bán) cho "Danh sách đi mua" (PLAN §3.4 P1).
-- Gom ở DB để không bị PostgREST cắt ở max_rows (1000) khi lịch sử dài (review 2026-12-09).
-- security_invoker: dòng theo RLS purchases / purchase_items (purchase.write hoặc finance.view_cost).
-- Giá ¥ lần gần nhất chỉ trả khi có finance.view_cost (người chỉ có purchase.write thấy NULL).
-- Phiếu huỷ và phiếu không có người bán bị bỏ qua. "Gần nhất" = ngày mua mới nhất, hoà thì phiếu tạo sau.
-- =============================================================================

create view public.v_variant_vendor_history
with (security_invoker = true)
as
with lines as (
  select
    pi.variant_id,
    p.vendor_id,
    p.purchase_date,
    p.created_at,
    pi.unit_cost_jpy,
    row_number() over (
      partition by pi.variant_id, p.vendor_id
      order by p.purchase_date desc, p.created_at desc, pi.id desc) as rn,
    count(*) over (partition by pi.variant_id, p.vendor_id) as times_bought
  from public.purchase_items pi
  join public.purchases p on p.id = pi.purchase_id
  where p.status <> 'CANCELLED'
    and p.vendor_id is not null
    and pi.variant_id is not null
)
select
  l.variant_id,
  l.vendor_id,
  v.name as vendor_name,
  l.purchase_date as last_purchase_date,
  (case when (select public.has_permission('finance.view_cost')) then l.unit_cost_jpy end)::numeric(12, 0)
    as last_unit_cost_jpy,
  l.times_bought::int as times_bought
from lines l
join public.vendors v on v.id = l.vendor_id
where l.rn = 1
  and v.is_active;

comment on view public.v_variant_vendor_history is
  'Mỗi (biến thể, người bán đang hoạt động): lần mua gần nhất và số lần mua, từ phiếu mua chưa huỷ. '
  'last_unit_cost_jpy = NULL khi thiếu finance.view_cost. Dòng theo RLS phiếu mua (security_invoker).';

revoke all on public.v_variant_vendor_history from public, anon, authenticated;
grant select on public.v_variant_vendor_history to authenticated, service_role;
