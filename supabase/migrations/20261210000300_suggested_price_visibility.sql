-- =============================================================================
-- 20261210000300 · Giá gợi ý cần cả finance.view_cost và finance.view_price
-- (quyết định chủ shop 2026-12-09: giá bán thường bằng đúng giá gợi ý, lộ giá gợi ý = lộ giá bán).
--
-- A. order_item_costs.suggested_unit_price_vnd: authenticated KHÔNG còn SELECT cột (quyền theo
--    cột, như order_items.unit_price_vnd ở 20261210000200). Không ai đọc thẳng được, kể cả
--    Super Admin; cũng không dò được qua WHERE / RETURNING (cần quyền SELECT cột).
-- B. View mới v_order_item_suggested_prices (chủ sở hữu, security_barrier): dòng lọc như RLS
--    order_item_costs_select (finance.view_cost); giá gợi ý = NULL khi thiếu finance.view_cost
--    HOẶC finance.view_price. Chỉ cấp SELECT.
-- C. v_order_item_financials đọc giá gợi ý qua view trên (giữ nguyên tên / thứ tự / kiểu cột).
--    v_order_item_details / v_quote_queue / v_quote_waiting / v_data_quality kế thừa qua f.* / d.*
--    và không đọc thẳng cột này, nên không cần định nghĩa lại.
--
-- Rà soát function / trigger / policy đụng tới cột (không cần sửa):
--   - create_purchase (security invoker): ON CONFLICT DO UPDATE SET suggested_unit_price_vnd =
--     excluded.suggested_unit_price_vnd sẽ VỠ (excluded.col cần SELECT cột trên bảng đích) →
--     định nghĩa lại ở mục D, gán từ biến. Cột arbiter order_item_id vẫn được SELECT.
--   - cancel_purchase (security invoker): UPDATE … SET suggested_unit_price_vnd = null WHERE
--     order_item_id = … — chỉ ghi, WHERE không đụng cột.
--   - recalculate_batch / set_item_actual_costs (security invoker): không đụng cột.
--   - guard_order_item_cost, audit_trigger (security definer, trigger): đọc NEW / OLD, không
--     cần quyền cột của người gọi.
--   - Policy order_item_costs_insert / _update: with check / using chỉ gọi has_permission.
--   Quyền ghi (INSERT / UPDATE) cột không đổi: người có quote.write / purchase.write vẫn ghi được.
--
-- Đường suy ra còn lại (CHỦ Ý không xử lý): người có finance.view_cost thấy giá vốn, tỷ giá,
-- cước / đóng gói ước tính và markup_pct, nên tự tính được giá gợi ý theo công thức PLAN §3.8.
-- Giá vốn thuộc quyền view_cost (đã chốt); view_price chỉ chặn đọc trực tiếp con số gợi ý.
-- Ngoài ra audit_logs (chỉ user.manage) lưu nguyên bản ghi order_item_costs, gồm cả cột này.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- A. Quyền theo cột
-- -----------------------------------------------------------------------------

revoke select on public.order_item_costs from anon, authenticated;
grant select (
  order_item_id, unit_cost_jpy, fx_rate_jpy_vnd, purchase_date, vendor_id,
  est_unit_shipping_vnd, est_unit_packing_vnd, markup_pct,
  unit_shipping_vnd, unit_packing_vnd, unit_other_vnd, shipping_override, updated_at
) on public.order_item_costs to authenticated;

-- -----------------------------------------------------------------------------
-- B. View giá gợi ý (chủ sở hữu đọc cột; tự lọc theo quyền của người gọi)
-- -----------------------------------------------------------------------------

create view public.v_order_item_suggested_prices
with (security_invoker = false, security_barrier = true)
as
select
  c.order_item_id,
  (case when (select public.has_permission('finance.view_cost'))
             and (select public.has_permission('finance.view_price'))
        then c.suggested_unit_price_vnd end)::numeric(14, 0) as suggested_unit_price_vnd
from public.order_item_costs c
where (select public.has_permission('finance.view_cost'))
  -- Không lộ cặp (dòng đơn, giá gợi ý) cho người không được đọc đơn.
  and (select public.has_permission('order.read'));

comment on view public.v_order_item_suggested_prices is
  'Giá gợi ý từng dòng đơn. Dòng: như RLS order_item_costs (finance.view_cost) và cần order.read. '
  'suggested_unit_price_vnd = NULL khi thiếu finance.view_cost hoặc finance.view_price. '
  'Chạy với quyền chủ sở hữu (bỏ qua RLS): khi đổi RLS order_item_costs_select phải sửa WHERE ở đây theo.';

revoke all on public.v_order_item_suggested_prices from public, anon, authenticated;
grant select on public.v_order_item_suggested_prices to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- C. v_order_item_financials — định nghĩa mới nhất (20261210000200), giá gợi ý qua view B.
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
    sp.suggested_unit_price_vnd,
    c.unit_shipping_vnd,
    c.unit_packing_vnd,
    coalesce(c.unit_other_vnd, 0) as unit_other_vnd,
    round(c.unit_cost_jpy * c.fx_rate_jpy_vnd) as unit_cost_vnd
  from public.order_items oi
  join public.sales_orders so on so.id = oi.sales_order_id
  left join public.v_order_item_prices pr on pr.order_item_id = oi.id
  left join public.order_item_costs c on c.order_item_id = oi.id
  left join public.v_order_item_suggested_prices sp on sp.order_item_id = oi.id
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
  'suggested_unit_price_vnd = NULL khi thiếu finance.view_cost hoặc finance.view_price; '
  'total_cost_vnd = NULL khi thiếu finance.view_profit; gross_profit_vnd / margin cần cả hai.';

-- -----------------------------------------------------------------------------
-- D. create_purchase — như bản 20261209000400, chỉ đổi cách ghi giá gợi ý.
-- INSERT … ON CONFLICT DO UPDATE SET col = excluded.col cần quyền SELECT cột col trên bảng đích
-- (Postgres đánh dấu cột của excluded vào selectedCols của bảng đích), nên sau khi thu hồi cột
-- câu cũ báo 42501. Tính giá gợi ý vào biến v_suggested rồi gán thẳng: chỉ còn là thao tác ghi.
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
  v_suggested numeric;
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

    v_suggested := public.suggested_unit_price(v_cost, v_fx, v_ship, v_pack, v_markup, v_round);

    perform pg_catalog.set_config('app.trusted_write', 'on', true);
    insert into public.purchase_items (purchase_id, order_item_id, variant_id, qty, unit_cost_jpy)
    values (v_id, v_oi_id, v_variant, v_qty, v_cost);

    insert into public.order_item_costs as c (
      order_item_id, unit_cost_jpy, fx_rate_jpy_vnd, purchase_date, vendor_id,
      est_unit_shipping_vnd, est_unit_packing_vnd, markup_pct, suggested_unit_price_vnd)
    values (
      v_oi_id, v_cost, v_fx, v_date, p_vendor_id,
      v_ship, v_pack, v_markup, v_suggested)
    on conflict (order_item_id) do update set
      unit_cost_jpy            = excluded.unit_cost_jpy,
      fx_rate_jpy_vnd          = excluded.fx_rate_jpy_vnd,
      purchase_date            = excluded.purchase_date,
      vendor_id                = excluded.vendor_id,
      est_unit_shipping_vnd    = excluded.est_unit_shipping_vnd,
      est_unit_packing_vnd     = excluded.est_unit_packing_vnd,
      markup_pct               = excluded.markup_pct,
      suggested_unit_price_vnd = v_suggested;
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
