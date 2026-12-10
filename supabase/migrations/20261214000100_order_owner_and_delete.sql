-- =============================================================================
-- Đơn bán: tách người tạo / người phụ trách; huỷ đơn cho mọi admin; xoá hẳn đơn đã huỷ (order.delete).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Người tạo (created_by, hệ thống ghi) khác người phụ trách (owner_id, chọn được)
-- -----------------------------------------------------------------------------

alter table public.sales_orders add column created_by uuid references public.profiles (id) default auth.uid();
update public.sales_orders set created_by = owner_id where created_by is null;
comment on column public.sales_orders.created_by is 'Người tạo đơn: hệ thống ghi, không sửa được.';
comment on column public.sales_orders.owner_id is 'Người phụ trách: chọn khi tạo đơn, đổi được.';

create or replace function public.stamp_sales_order_people()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.created_by := (select auth.uid());
  else
    new.created_by := old.created_by;
  end if;
  if new.owner_id is not null
     and (tg_op = 'INSERT' or new.owner_id is distinct from old.owner_id)
     and not exists (select 1 from public.profiles p where p.id = new.owner_id and p.is_active) then
    raise exception 'Người phụ trách không tồn tại hoặc đã bị khoá';
  end if;
  return new;
end;
$$;
revoke execute on function public.stamp_sales_order_people() from public, anon, authenticated;

create trigger c_stamp_people before insert or update on public.sales_orders
  for each row execute function public.stamp_sales_order_people();

drop function public.create_sales_order(uuid, uuid, date, text, numeric, text, jsonb);

create function public.create_sales_order(
  p_customer_id uuid,
  p_address_id  uuid,
  p_order_date  date,
  p_channel     text,
  p_deposit_pct numeric,
  p_note        text,
  p_items       jsonb,
  p_owner_id    uuid default null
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

  insert into public.sales_orders (id, customer_id, address_id, order_date, channel, deposit_pct, note, owner_id)
  values (
    v_id, p_customer_id, p_address_id, coalesce(p_order_date, current_date),
    coalesce(nullif(btrim(p_channel), ''), 'zalo'),
    coalesce(p_deposit_pct, public.setting_numeric('default_deposit_pct'), 0),
    nullif(btrim(p_note), ''),
    coalesce(p_owner_id, (select auth.uid())));

  perform public._insert_order_items(v_id, p_items);
  return v_id;
end;
$$;
revoke execute on function public.create_sales_order(uuid, uuid, date, text, numeric, text, jsonb, uuid) from public, anon;
grant execute on function public.create_sales_order(uuid, uuid, date, text, numeric, text, jsonb, uuid) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 2. Quyền: admin thường huỷ được đơn; xoá hẳn chỉ Super Admin (quyền order.delete)
-- -----------------------------------------------------------------------------

insert into public.permissions (code, module, description) values
  ('order.delete', 'order', 'Xoá hẳn đơn đã huỷ khỏi cơ sở dữ liệu')
on conflict (code) do nothing;

insert into public.role_permissions (role_id, permission_code)
select r.id, p.code
from public.roles r
join (values ('super_admin', 'order.delete'), ('admin_jp', 'order.cancel'), ('admin_vn', 'order.cancel')) as p(role, code)
  on p.role = r.code
on conflict do nothing;

-- -----------------------------------------------------------------------------
-- 3. Xoá đơn đã huỷ
-- Guard dòng phiếu mua / phân bổ thanh toán: như bản 20261209000400, mở đúng hai thao tác dọn dẹp
-- khi có cờ ghi tin cậy.
-- -----------------------------------------------------------------------------

create or replace function public.guard_purchase_item()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  if tg_op = 'DELETE' then
    raise exception 'Không xoá được dòng phiếu mua; hãy huỷ phiếu mua';
  end if;
  if not public._trusted_write() then
    raise exception using errcode = '42501', message = 'Dòng phiếu mua chỉ tạo qua Tạo phiếu mua';
  end if;
  if tg_op = 'UPDATE' then
    -- delete_cancelled_order: gỡ liên kết dòng đơn khỏi phiếu mua đã huỷ
    if new.order_item_id is null
       and (new.id, new.purchase_id, new.variant_id, new.qty, new.unit_cost_jpy)
           is not distinct from (old.id, old.purchase_id, old.variant_id, old.qty, old.unit_cost_jpy) then
      return new;
    end if;
    raise exception 'Không sửa được dòng phiếu mua';
  end if;
  return new;
end;
$$;

drop trigger b_guard on public.payment_allocations;
create trigger b_guard before insert or update on public.payment_allocations
  for each row execute function public.guard_payment_allocation();

create function public.guard_payment_allocation_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is not null and not public._trusted_write() then
    raise exception 'Không xoá được phân bổ thanh toán; hãy huỷ khoản thanh toán';
  end if;
  return old;
end;
$$;
revoke execute on function public.guard_payment_allocation_delete() from public, anon, authenticated;
create trigger b_guard_delete before delete on public.payment_allocations
  for each row execute function public.guard_payment_allocation_delete();

create function public.delete_cancelled_order(p_order_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_so     text;
  v_status text;
  v_po     text;
begin
  perform public.require_permission('order.delete');
  select so.so_number, so.status into v_so, v_status
  from public.sales_orders so where so.id = p_order_id for update;
  if not found then
    raise exception 'Không tìm thấy đơn hàng';
  end if;
  perform 1 from public.order_items oi where oi.sales_order_id = p_order_id for update;

  if v_status <> 'CANCELLED' or exists (
    select 1 from public.order_items oi
    where oi.sales_order_id = p_order_id and oi.status not in ('CANCELLED', 'RETURNED', 'TRANSFERRED')) then
    raise exception 'Chỉ xoá được đơn đã huỷ';
  end if;
  if exists (select 1 from public.order_items oi
             where oi.sales_order_id = p_order_id and oi.status = 'RETURNED') then
    raise exception 'Đơn % có hàng khách đã trả lại, phải giữ để đối chiếu nên không xoá được', v_so;
  end if;
  if exists (select 1 from public.order_items oi
             where oi.sales_order_id = p_order_id
               and (oi.status = 'TRANSFERRED' or oi.transferred_from_item_id is not null)) then
    raise exception 'Đơn % có hàng tồn đã chuyển qua lại với đơn khác nên không xoá được', v_so;
  end if;
  select p.po_number into v_po
  from public.purchase_items pi
  join public.purchases p on p.id = pi.purchase_id
  join public.order_items oi on oi.id = pi.order_item_id
  where oi.sales_order_id = p_order_id and p.status <> 'CANCELLED'
  limit 1;
  if v_po is not null then
    raise exception 'Đơn % có hàng đã mua trong đơn mua % còn hiệu lực nên không xoá được', v_so, v_po;
  end if;
  if exists (
    select 1 from public.payment_allocations pa
    join public.payments pm on pm.id = pa.payment_id
    where pa.sales_order_id = p_order_id and pm.status = 'POSTED') then
    raise exception 'Đơn % còn khoản thu chưa huỷ nên không xoá được', v_so;
  end if;

  perform pg_catalog.set_config('app.trusted_write', 'on', true);

  -- Giữ bản chụp các mục trong nhật ký thao tác (header đã có trigger audit riêng).
  insert into public.audit_logs (table_name, record_id, action, old_data, changed_by)
  select 'order_items', oi.id::text, 'DELETE', to_jsonb(oi), (select auth.uid())
  from public.order_items oi where oi.sales_order_id = p_order_id;

  update public.purchase_items set order_item_id = null
  where order_item_id in (select oi.id from public.order_items oi where oi.sales_order_id = p_order_id);
  delete from public.payment_allocations where sales_order_id = p_order_id;
  delete from public.order_items where sales_order_id = p_order_id;
  delete from public.sales_orders where id = p_order_id;

  perform pg_catalog.set_config('app.trusted_write', 'off', true);
  return v_so;
end;
$$;
revoke execute on function public.delete_cancelled_order(uuid) from public, anon;
grant execute on function public.delete_cancelled_order(uuid) to authenticated, service_role;
