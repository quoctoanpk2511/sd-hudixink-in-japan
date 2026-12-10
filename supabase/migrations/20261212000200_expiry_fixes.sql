-- =============================================================================
-- Hạn sử dụng: sửa sau review (20261212000100)
-- 1. Chỉ cảnh báo hàng shop đang giữ (đã mua, chưa giao).
-- 2. Mục quay về trước khi mua (huỷ đơn mua, hết hàng…) thì bỏ hạn sử dụng: món mua lại là lô khác.
-- 3. updated_by luôn là người đang ghi, không nhận từ client.
-- =============================================================================

create or replace view public.v_item_expiry
with (security_invoker = true)
as
select
  e.order_item_id,
  e.expiry_date,
  (e.expiry_date - d.today) as days_left,
  (oi.status in ('PURCHASED', 'PACKED', 'SHIPPED', 'ARRIVED_VN')
    and e.expiry_date - d.today <= coalesce(public.setting_numeric('expiry_warning_days'), 7)) as is_warning
from public.order_item_expiries e
join public.order_items oi on oi.id = e.order_item_id
cross join (select (now() at time zone 'Asia/Ho_Chi_Minh')::date as today) d;

create or replace function public.clear_item_expiry()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.order_item_expiries where order_item_id = new.id;
  return null;
end;
$$;
revoke execute on function public.clear_item_expiry() from public, anon, authenticated;

create trigger order_items_clear_expiry
  after update of status on public.order_items
  for each row
  when (old.status is distinct from new.status and new.status in ('WISHLIST', 'CONFIRMED', 'OUT_OF_STOCK'))
  execute function public.clear_item_expiry();

create or replace function public.stamp_item_expiry()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_by := (select auth.uid());
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function public.stamp_item_expiry() from public, anon, authenticated;

drop trigger order_item_expiries_set_updated_at on public.order_item_expiries;
create trigger order_item_expiries_stamp
  before insert or update on public.order_item_expiries
  for each row execute function public.stamp_item_expiry();
