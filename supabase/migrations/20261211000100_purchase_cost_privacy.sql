-- =============================================================================
-- 20261211000100 · Giá mua ¥ của dòng phiếu mua (purchase_items.unit_cost_jpy) chỉ đọc được khi có
-- finance.view_cost (quyết định chủ shop 2026-12-10). Trước đây người chỉ có purchase.write
-- (RLS purchase_items_select = purchase.write HOẶC finance.view_cost) đọc thẳng được cột này.
--
-- A. Quyền theo cột: authenticated KHÔNG còn SELECT cột unit_cost_jpy (như order_items.unit_price_vnd
--    ở 20261210000200, order_item_costs.suggested_unit_price_vnd ở 20261210000300). Không ai đọc
--    thẳng được, kể cả Super Admin; cũng không dò được qua WHERE / RETURNING.
--    Quyền INSERT không đổi (policy purchase_items_insert + guard_purchase_item: chỉ create_purchase).
-- B. View mới v_purchase_item_costs (chủ sở hữu, security_barrier): dòng lọc như RLS
--    purchase_items_select (purchase.write hoặc finance.view_cost); unit_cost_jpy = NULL khi thiếu
--    finance.view_cost. Chỉ cấp SELECT.
-- C. v_variant_vendor_history (20261210000400, security_invoker) đọc pi.unit_cost_jpy nên sẽ vỡ →
--    định nghĩa lại thành view chủ sở hữu, security_barrier, tự lọc dòng theo cùng điều kiện
--    (giữ nguyên tên / thứ tự / kiểu cột, logic "lần gần nhất" và quyền cấp). Không view nào phụ thuộc.
--
-- Rà soát function / trigger / policy đụng tới purchase_items (không cần sửa):
--   - create_purchase (security invoker, bản mới nhất 20261210000300): INSERT … VALUES không có
--     RETURNING → chỉ cần quyền INSERT, không cần SELECT cột. Policy purchase_items_insert chỉ gọi
--     has_permission.
--   - cancel_purchase (security invoker): chỉ đọc pi.purchase_id, pi.order_item_id (vẫn được SELECT).
--   - guard_order_item (security definer, trigger): đọc pi.order_item_id / pi.purchase_id.
--   - guard_purchase_item (security definer, trigger): không đọc cột giá.
--   - Policy purchase_items_select / _insert: chỉ gọi has_permission.
--
-- Hiện trạng ghi nhận (KHÔNG đổi ở migration này): create_purchase upsert order_item_costs, mà
-- policy order_item_costs_insert / _update cần finance.view_cost, nên người có purchase.write nhưng
-- thiếu finance.view_cost vốn đã KHÔNG tạo được phiếu mua; cancel_purchase của người đó không lỗi
-- nhưng UPDATE order_item_costs bị RLS lọc 0 dòng (snapshot giá vốn không được xoá).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- A. Quyền theo cột
-- -----------------------------------------------------------------------------

revoke select on public.purchase_items from anon, authenticated;
grant select (id, purchase_id, order_item_id, variant_id, qty) on public.purchase_items to authenticated;

-- -----------------------------------------------------------------------------
-- B. View giá mua từng dòng phiếu mua (chủ sở hữu đọc cột; tự lọc theo quyền của người gọi)
-- -----------------------------------------------------------------------------

create view public.v_purchase_item_costs
with (security_invoker = false, security_barrier = true)
as
select
  pi.id          as purchase_item_id,
  pi.purchase_id,
  (case when (select public.has_permission('finance.view_cost'))
        then pi.unit_cost_jpy end)::numeric(12, 0) as unit_cost_jpy
from public.purchase_items pi
where (select public.has_permission('purchase.write'))
   or (select public.has_permission('finance.view_cost'));

comment on view public.v_purchase_item_costs is
  'Giá mua ¥ từng dòng phiếu mua. Dòng: như RLS purchase_items_select (purchase.write hoặc finance.view_cost). '
  'unit_cost_jpy = NULL khi thiếu finance.view_cost. '
  'Chạy với quyền chủ sở hữu (bỏ qua RLS): khi đổi RLS purchase_items_select phải sửa WHERE ở đây theo.';

revoke all on public.v_purchase_item_costs from public, anon, authenticated;
grant select on public.v_purchase_item_costs to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- C. v_variant_vendor_history — chủ sở hữu, tự lọc dòng (bản cũ security_invoker đọc thẳng cột giá)
-- -----------------------------------------------------------------------------

drop view public.v_variant_vendor_history;

create view public.v_variant_vendor_history
with (security_invoker = false, security_barrier = true)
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
    -- Như RLS purchases_select / purchase_items_select (view bỏ qua RLS).
    and ((select public.has_permission('purchase.write'))
         or (select public.has_permission('finance.view_cost')))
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
  'Dòng: như RLS phiếu mua (purchase.write hoặc finance.view_cost). last_unit_cost_jpy = NULL khi thiếu '
  'finance.view_cost. Chạy với quyền chủ sở hữu (bỏ qua RLS): khi đổi RLS purchases_select / '
  'purchase_items_select phải sửa WHERE ở đây theo.';

revoke all on public.v_variant_vendor_history from public, anon, authenticated;
grant select on public.v_variant_vendor_history to authenticated, service_role;
