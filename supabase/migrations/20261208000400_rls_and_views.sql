-- =============================================================================
-- 0400 · Row Level Security + view tài chính
-- Nguyên tắc: policy chỉ gọi public.has_permission('<code>'), không viết cứng vai trò.
-- anon không có policy nào: mọi truy cập cần đăng nhập.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Quyền thực thi function
-- -----------------------------------------------------------------------------

revoke execute on function public.next_document_number(text) from public, anon;
grant execute on function public.next_document_number(text) to authenticated, service_role;

revoke execute on function public.has_permission(text) from public, anon;
revoke execute on function public.current_permissions() from public, anon;
revoke execute on function public.is_super_admin() from public, anon;
revoke execute on function public.setting_numeric(text) from public, anon;
revoke execute on function public.current_fx_rate() from public, anon;
grant execute on function public.has_permission(text) to authenticated, service_role;
grant execute on function public.current_permissions() to authenticated, service_role;
grant execute on function public.is_super_admin() to authenticated, service_role;
grant execute on function public.setting_numeric(text) to authenticated, service_role;
grant execute on function public.current_fx_rate() to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Bật RLS cho mọi bảng
-- -----------------------------------------------------------------------------

alter table public.profiles              enable row level security;
alter table public.roles                 enable row level security;
alter table public.permissions           enable row level security;
alter table public.role_permissions      enable row level security;
alter table public.user_roles            enable row level security;
alter table public.app_settings          enable row level security;
alter table public.app_settings_history  enable row level security;
alter table public.number_range_objects  enable row level security;
alter table public.number_ranges         enable row level security;
alter table public.audit_logs            enable row level security;
alter table public.categories            enable row level security;
alter table public.brands                enable row level security;
alter table public.products              enable row level security;
alter table public.product_variants      enable row level security;
alter table public.product_aliases       enable row level security;
alter table public.customers             enable row level security;
alter table public.customer_addresses    enable row level security;
alter table public.vendors               enable row level security;
alter table public.carriers              enable row level security;
alter table public.batches               enable row level security;
alter table public.batch_parcels         enable row level security;
alter table public.batch_costs           enable row level security;
alter table public.sales_orders          enable row level security;
alter table public.order_items           enable row level security;
alter table public.order_item_costs      enable row level security;
alter table public.order_item_history    enable row level security;
alter table public.purchases             enable row level security;
alter table public.purchase_items        enable row level security;
alter table public.payments              enable row level security;
alter table public.payment_allocations   enable row level security;

-- -----------------------------------------------------------------------------
-- Người dùng & phân quyền
-- -----------------------------------------------------------------------------

create policy profiles_select on public.profiles
  for select to authenticated using (true);
create policy profiles_update on public.profiles
  for update to authenticated
  using (id = (select auth.uid()) or (select public.has_permission('user.manage')))
  with check (id = (select auth.uid()) or (select public.has_permission('user.manage')));

-- Người dùng tự sửa hồ sơ chỉ được đổi tên và số điện thoại.
create or replace function public.protect_profile_fields()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not public.has_permission('user.manage')
     and (new.is_active is distinct from old.is_active or new.region is distinct from old.region) then
    raise exception 'Chỉ người có quyền user.manage mới đổi được trạng thái / khu vực tài khoản';
  end if;
  return new;
end;
$$;

create trigger profiles_protect_fields
  before update on public.profiles
  for each row execute function public.protect_profile_fields();

create policy roles_select on public.roles
  for select to authenticated using (true);
create policy roles_write on public.roles
  for all to authenticated
  using ((select public.has_permission('role.manage')))
  with check ((select public.has_permission('role.manage')));

create policy permissions_select on public.permissions
  for select to authenticated using (true);

create policy role_permissions_select on public.role_permissions
  for select to authenticated using (true);
create policy role_permissions_write on public.role_permissions
  for all to authenticated
  using ((select public.has_permission('role.manage')))
  with check ((select public.has_permission('role.manage')));

create policy user_roles_select on public.user_roles
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.has_permission('user.manage')));
create policy user_roles_write on public.user_roles
  for all to authenticated
  using ((select public.has_permission('user.manage')))
  with check ((select public.has_permission('user.manage')));

-- -----------------------------------------------------------------------------
-- Cài đặt, số chứng từ, audit
-- -----------------------------------------------------------------------------

create policy app_settings_select on public.app_settings
  for select to authenticated using (true);
create policy app_settings_insert on public.app_settings
  for insert to authenticated with check ((select public.has_permission('settings.write')));
create policy app_settings_update on public.app_settings
  for update to authenticated
  using (
    (select public.has_permission('settings.write'))
    or (key = 'fx_rate_jpy_vnd' and (select public.has_permission('settings.fx')))
  )
  with check (
    (select public.has_permission('settings.write'))
    or (key = 'fx_rate_jpy_vnd' and (select public.has_permission('settings.fx')))
  );
create policy app_settings_delete on public.app_settings
  for delete to authenticated using ((select public.has_permission('settings.write')));

create policy app_settings_history_select on public.app_settings_history
  for select to authenticated
  using ((select public.has_permission('settings.write')) or (select public.has_permission('settings.fx')));

create policy number_range_objects_select on public.number_range_objects
  for select to authenticated using (true);
-- number_ranges: không có policy; chỉ next_document_number() (security definer) đụng tới.

create policy audit_logs_select on public.audit_logs
  for select to authenticated using ((select public.has_permission('user.manage')));

-- -----------------------------------------------------------------------------
-- Master data
-- -----------------------------------------------------------------------------

create policy categories_select on public.categories
  for select to authenticated using ((select public.has_permission('product.read')));
create policy categories_write on public.categories
  for all to authenticated
  using ((select public.has_permission('settings.write')))
  with check ((select public.has_permission('settings.write')));

create policy brands_select on public.brands
  for select to authenticated using ((select public.has_permission('product.read')));
create policy brands_write on public.brands
  for all to authenticated
  using ((select public.has_permission('product.write')))
  with check ((select public.has_permission('product.write')));

create policy products_select on public.products
  for select to authenticated using ((select public.has_permission('product.read')));
create policy products_write on public.products
  for all to authenticated
  using ((select public.has_permission('product.write')))
  with check ((select public.has_permission('product.write')));

create policy product_variants_select on public.product_variants
  for select to authenticated using ((select public.has_permission('product.read')));
create policy product_variants_write on public.product_variants
  for all to authenticated
  using ((select public.has_permission('product.write')))
  with check ((select public.has_permission('product.write')));

create policy product_aliases_select on public.product_aliases
  for select to authenticated using ((select public.has_permission('product.read')));
create policy product_aliases_write on public.product_aliases
  for all to authenticated
  using ((select public.has_permission('product.write')))
  with check ((select public.has_permission('product.write')));

create policy customers_select on public.customers
  for select to authenticated using ((select public.has_permission('customer.read')));
create policy customers_write on public.customers
  for all to authenticated
  using ((select public.has_permission('customer.write')))
  with check ((select public.has_permission('customer.write')));

create policy customer_addresses_select on public.customer_addresses
  for select to authenticated using ((select public.has_permission('customer.read')));
create policy customer_addresses_write on public.customer_addresses
  for all to authenticated
  using ((select public.has_permission('customer.write')))
  with check ((select public.has_permission('customer.write')));

create policy vendors_select on public.vendors
  for select to authenticated using (true);
create policy vendors_write on public.vendors
  for all to authenticated
  using ((select public.has_permission('vendor.write')))
  with check ((select public.has_permission('vendor.write')));

create policy carriers_select on public.carriers
  for select to authenticated using (true);
create policy carriers_write on public.carriers
  for all to authenticated
  using ((select public.has_permission('carrier.write')))
  with check ((select public.has_permission('carrier.write')));

-- -----------------------------------------------------------------------------
-- Đợt vận chuyển
-- -----------------------------------------------------------------------------

create policy batches_select on public.batches
  for select to authenticated
  using ((select public.has_permission('order.read')) or (select public.has_permission('batch.write')));
create policy batches_write on public.batches
  for all to authenticated
  using ((select public.has_permission('batch.write')))
  with check ((select public.has_permission('batch.write')));

create policy batch_parcels_select on public.batch_parcels
  for select to authenticated
  using ((select public.has_permission('order.read')) or (select public.has_permission('batch.write')));
create policy batch_parcels_write on public.batch_parcels
  for all to authenticated
  using ((select public.has_permission('batch.write')))
  with check ((select public.has_permission('batch.write')));

create policy batch_costs_select on public.batch_costs
  for select to authenticated using ((select public.has_permission('finance.view_cost')));
create policy batch_costs_write on public.batch_costs
  for all to authenticated
  using ((select public.has_permission('batch.write')))
  with check ((select public.has_permission('batch.write')));

-- -----------------------------------------------------------------------------
-- Đơn hàng (không có policy DELETE: chứng từ chỉ được huỷ, không xoá)
-- Kiểm tra chuyển trạng thái chi tiết (ai được chuyển bước nào) sẽ làm ở Giai đoạn 1.
-- -----------------------------------------------------------------------------

create policy sales_orders_select on public.sales_orders
  for select to authenticated using ((select public.has_permission('order.read')));
create policy sales_orders_insert on public.sales_orders
  for insert to authenticated with check ((select public.has_permission('order.create')));
create policy sales_orders_update on public.sales_orders
  for update to authenticated
  using ((select public.has_permission('order.update')) or (select public.has_permission('order.cancel')))
  with check ((select public.has_permission('order.update')) or (select public.has_permission('order.cancel')));

create policy order_items_select on public.order_items
  for select to authenticated using ((select public.has_permission('order.read')));
create policy order_items_insert on public.order_items
  for insert to authenticated
  with check ((select public.has_permission('order.create')) or (select public.has_permission('order.update')));
create policy order_items_update on public.order_items
  for update to authenticated
  using (
    (select public.has_permission('order.update')) or (select public.has_permission('order.cancel'))
    or (select public.has_permission('status.jp')) or (select public.has_permission('status.vn'))
    or (select public.has_permission('quote.write')) or (select public.has_permission('quote.accept'))
    or (select public.has_permission('batch.write')) or (select public.has_permission('purchase.write'))
  )
  with check (
    (select public.has_permission('order.update')) or (select public.has_permission('order.cancel'))
    or (select public.has_permission('status.jp')) or (select public.has_permission('status.vn'))
    or (select public.has_permission('quote.write')) or (select public.has_permission('quote.accept'))
    or (select public.has_permission('batch.write')) or (select public.has_permission('purchase.write'))
  );

create policy order_item_costs_select on public.order_item_costs
  for select to authenticated using ((select public.has_permission('finance.view_cost')));
create policy order_item_costs_insert on public.order_item_costs
  for insert to authenticated
  with check (
    (select public.has_permission('finance.view_cost')) and (
      (select public.has_permission('purchase.write')) or (select public.has_permission('quote.write'))
      or (select public.has_permission('batch.write')))
  );
create policy order_item_costs_update on public.order_item_costs
  for update to authenticated
  using (
    (select public.has_permission('finance.view_cost')) and (
      (select public.has_permission('purchase.write')) or (select public.has_permission('quote.write'))
      or (select public.has_permission('batch.write')))
  )
  with check (
    (select public.has_permission('finance.view_cost')) and (
      (select public.has_permission('purchase.write')) or (select public.has_permission('quote.write'))
      or (select public.has_permission('batch.write')))
  );

create policy order_item_history_select on public.order_item_history
  for select to authenticated using ((select public.has_permission('order.read')));

-- -----------------------------------------------------------------------------
-- Phiếu mua
-- -----------------------------------------------------------------------------

create policy purchases_select on public.purchases
  for select to authenticated
  using ((select public.has_permission('purchase.write')) or (select public.has_permission('finance.view_cost')));
create policy purchases_insert on public.purchases
  for insert to authenticated with check ((select public.has_permission('purchase.write')));
create policy purchases_update on public.purchases
  for update to authenticated
  using ((select public.has_permission('purchase.write')))
  with check ((select public.has_permission('purchase.write')));

create policy purchase_items_select on public.purchase_items
  for select to authenticated
  using ((select public.has_permission('purchase.write')) or (select public.has_permission('finance.view_cost')));
create policy purchase_items_write on public.purchase_items
  for all to authenticated
  using ((select public.has_permission('purchase.write')))
  with check ((select public.has_permission('purchase.write')));

-- -----------------------------------------------------------------------------
-- Thanh toán
-- -----------------------------------------------------------------------------

create policy payments_select on public.payments
  for select to authenticated using ((select public.has_permission('payment.read')));
create policy payments_insert on public.payments
  for insert to authenticated with check ((select public.has_permission('payment.write')));
create policy payments_update on public.payments
  for update to authenticated
  using ((select public.has_permission('payment.write')))
  with check ((select public.has_permission('payment.write')));

create policy payment_allocations_select on public.payment_allocations
  for select to authenticated using ((select public.has_permission('payment.read')));
create policy payment_allocations_write on public.payment_allocations
  for all to authenticated
  using ((select public.has_permission('payment.write')))
  with check ((select public.has_permission('payment.write')));

-- =============================================================================
-- View tài chính (security_invoker: RLS của người gọi được áp dụng)
-- Người thiếu finance.view_cost: các cột giá vốn / chi phí = NULL (vì RLS ẩn order_item_costs).
-- Người thiếu finance.view_profit: các cột lợi nhuận = NULL.
-- Công thức phải khớp src/lib/finance.ts (PLAN §5).
-- =============================================================================

create view public.v_order_item_financials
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
    end as total_cost_vnd
  from base b
)
select
  calc.*,
  case
    when calc.is_complete and (select public.has_permission('finance.view_profit'))
    then calc.revenue_vnd - calc.total_cost_vnd
  end as gross_profit_vnd,
  case
    when calc.is_complete and calc.revenue_vnd > 0 and (select public.has_permission('finance.view_profit'))
    then round((calc.revenue_vnd - calc.total_cost_vnd) / calc.revenue_vnd, 4)
  end as margin
from calc;

comment on view public.v_order_item_financials is
  'Doanh thu / chi phí / lợi nhuận từng dòng đơn. Dòng thiếu dữ liệu không bị ước đoán (is_complete = false).';

create view public.v_batch_summary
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
                        and f.price_status <> 'REJECTED') as needs_review_count
from public.batches b
left join public.v_order_item_financials f on f.batch_id = b.id
group by b.id;

create view public.v_sales_order_summary
with (security_invoker = true)
as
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
group by so.id, cu.name;
