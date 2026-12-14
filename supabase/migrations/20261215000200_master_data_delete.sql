-- =============================================================================
-- Xoá hẳn dữ liệu gốc (sản phẩm, khách hàng, người bán, đơn vị vận chuyển) chưa chứng từ nào dùng.
--
-- - Quyền riêng từng module: product.delete, customer.delete, vendor.delete, carrier.delete
--   (mặc định chỉ Super Admin). Đã có trong chứng từ thì từ chối, báo người dùng ngừng sử dụng
--   (is_active = false: ngừng bán / ngừng giao dịch / ngừng dùng) thay vì xoá. Chứng từ không bao giờ bị xoá ở đây.
-- - Xoá qua RPC security definer; mỗi lần xoá ghi bản chụp (kể cả biến thể, bí danh, địa chỉ) vào
--   audit_logs vì các bảng dữ liệu gốc không có trigger audit.
-- - Chặn DELETE thẳng từ app trên 5 bảng gốc (trước đây policy "for all" của *.write cho phép xoá
--   bản ghi chưa dùng mà không để lại nhật ký). Bí danh và địa chỉ vẫn xoá thẳng được như cũ.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Quyền
-- -----------------------------------------------------------------------------

insert into public.permissions (code, module, description) values
  ('product.delete',  'product',  'Xoá hẳn sản phẩm chưa có trong chứng từ nào'),
  ('customer.delete', 'customer', 'Xoá hẳn khách hàng chưa có chứng từ nào'),
  ('vendor.delete',   'vendor',   'Xoá hẳn người bán chưa có trong chứng từ nào'),
  ('carrier.delete',  'carrier',  'Xoá hẳn đơn vị vận chuyển chưa dùng cho chuyến hàng nào')
on conflict (code) do nothing;

insert into public.role_permissions (role_id, permission_code)
select r.id, p.code
from public.roles r
cross join (values ('product.delete'), ('customer.delete'), ('vendor.delete'), ('carrier.delete')) as p(code)
where r.code = 'super_admin'
on conflict do nothing;

-- -----------------------------------------------------------------------------
-- 2. Chặn xoá thẳng bảng gốc: chỉ RPC xoá (đặt cờ ghi tin cậy) hoặc hệ thống (không có auth.uid()).
-- TG_ARGV[0] = mã quyền xoá tương ứng, chỉ để báo cho người dùng.
-- -----------------------------------------------------------------------------

create function public.guard_master_data_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is not null and not public._trusted_write() then
    raise exception 'Không xoá thẳng được dữ liệu gốc; hãy dùng chức năng Xoá (cần quyền %)', tg_argv[0]
      using errcode = '42501';
  end if;
  return old;
end;
$$;
revoke execute on function public.guard_master_data_delete() from public, anon, authenticated;

create trigger b_guard_delete before delete on public.products
  for each row execute function public.guard_master_data_delete('product.delete');
create trigger b_guard_delete before delete on public.product_variants
  for each row execute function public.guard_master_data_delete('product.delete');
create trigger b_guard_delete before delete on public.customers
  for each row execute function public.guard_master_data_delete('customer.delete');
create trigger b_guard_delete before delete on public.vendors
  for each row execute function public.guard_master_data_delete('vendor.delete');
create trigger b_guard_delete before delete on public.carriers
  for each row execute function public.guard_master_data_delete('carrier.delete');

-- -----------------------------------------------------------------------------
-- 3. Xoá sản phẩm (kèm biến thể, bí danh)
-- Biến thể được tham chiếu bởi: order_items (đơn bán, cả hàng tồn), purchase_items (đơn mua),
-- quotation_items (báo giá). Giá vốn / hạn dùng / lịch sử gắn theo order_items nên đã bao trong đó.
-- -----------------------------------------------------------------------------

create function public.delete_product(p_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
  v_doc  text;
begin
  perform public.require_permission('product.delete');
  select p.name_vi into v_name from public.products p where p.id = p_id for update;
  if not found then
    raise exception 'Không tìm thấy sản phẩm';
  end if;
  perform 1 from public.product_variants pv where pv.product_id = p_id for update;

  select coalesce(
    (select so.so_number from public.order_items oi
       join public.product_variants pv on pv.id = oi.variant_id
       join public.sales_orders so on so.id = oi.sales_order_id
     where pv.product_id = p_id order by so.so_number limit 1),
    (select po.po_number from public.purchase_items pi
       join public.product_variants pv on pv.id = pi.variant_id
       join public.purchases po on po.id = pi.purchase_id
     where pv.product_id = p_id order by po.po_number limit 1),
    (select q.qt_number from public.quotation_items qi
       join public.product_variants pv on pv.id = qi.variant_id
       join public.quotations q on q.id = qi.quotation_id
     where pv.product_id = p_id order by q.qt_number limit 1))
  into v_doc;
  if v_doc is not null then
    raise exception 'Sản phẩm "%" đã có trong chứng từ % nên không xoá được; hãy ngừng bán', v_name, v_doc;
  end if;

  begin
    perform pg_catalog.set_config('app.trusted_write', 'on', true);

    insert into public.audit_logs (table_name, record_id, action, old_data, changed_by)
    select 'product_aliases', a.id::text, 'DELETE', to_jsonb(a), (select auth.uid())
    from public.product_aliases a
    join public.product_variants pv on pv.id = a.variant_id
    where pv.product_id = p_id;
    insert into public.audit_logs (table_name, record_id, action, old_data, changed_by)
    select 'product_variants', pv.id::text, 'DELETE',
      -- Bỏ giá vốn / giá bán khỏi bản chụp: các cột này bị ẩn theo cột (finance.view_cost / view_price).
      to_jsonb(pv) - 'ref_cost_jpy' - 'ref_cost_currency' - 'last_price_vnd', (select auth.uid())
    from public.product_variants pv where pv.product_id = p_id;
    insert into public.audit_logs (table_name, record_id, action, old_data, changed_by)
    select 'products', p.id::text, 'DELETE', to_jsonb(p), (select auth.uid())
    from public.products p where p.id = p_id;

    delete from public.product_aliases
    where variant_id in (select pv.id from public.product_variants pv where pv.product_id = p_id);
    delete from public.product_variants where product_id = p_id;
    delete from public.products where id = p_id;

    perform pg_catalog.set_config('app.trusted_write', 'off', true);
  exception when foreign_key_violation then
    raise exception 'Dữ liệu này đang được chứng từ khác dùng nên không xoá được; hãy ngừng sử dụng thay vì xoá';
  end;
  return v_name;
end;
$$;
revoke execute on function public.delete_product(uuid) from public, anon;
grant execute on function public.delete_product(uuid) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 4. Xoá khách hàng (kèm địa chỉ)
-- Khách được tham chiếu bởi: sales_orders (customer_id, address_id), quotations, payments.
-- -----------------------------------------------------------------------------

create function public.delete_customer(p_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
  v_doc  text;
begin
  perform public.require_permission('customer.delete');
  select c.name into v_name from public.customers c where c.id = p_id for update;
  if not found then
    raise exception 'Không tìm thấy khách hàng';
  end if;

  select coalesce(
    (select so.so_number from public.sales_orders so
     where so.customer_id = p_id
        or so.address_id in (select a.id from public.customer_addresses a where a.customer_id = p_id)
     order by so.so_number limit 1),
    (select q.qt_number from public.quotations q where q.customer_id = p_id order by q.qt_number limit 1))
  into v_doc;
  if v_doc is not null then
    raise exception 'Khách hàng "%" đã có trong chứng từ % nên không xoá được; hãy chuyển sang ngừng giao dịch', v_name, v_doc;
  end if;
  if exists (select 1 from public.payments pm where pm.customer_id = p_id) then
    raise exception 'Khách hàng "%" đã có phiếu thu nên không xoá được; hãy chuyển sang ngừng giao dịch', v_name;
  end if;

  begin
    perform pg_catalog.set_config('app.trusted_write', 'on', true);

    insert into public.audit_logs (table_name, record_id, action, old_data, changed_by)
    select 'customer_addresses', a.id::text, 'DELETE', to_jsonb(a), (select auth.uid())
    from public.customer_addresses a where a.customer_id = p_id;
    insert into public.audit_logs (table_name, record_id, action, old_data, changed_by)
    select 'customers', c.id::text, 'DELETE', to_jsonb(c), (select auth.uid())
    from public.customers c where c.id = p_id;

    delete from public.customer_addresses where customer_id = p_id;
    delete from public.customers where id = p_id;

    perform pg_catalog.set_config('app.trusted_write', 'off', true);
  exception when foreign_key_violation then
    raise exception 'Dữ liệu này đang được chứng từ khác dùng nên không xoá được; hãy ngừng sử dụng thay vì xoá';
  end;
  return v_name;
end;
$$;
revoke execute on function public.delete_customer(uuid) from public, anon;
grant execute on function public.delete_customer(uuid) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 5. Xoá người bán
-- Người bán được tham chiếu bởi: purchases (đơn mua), order_item_costs (người bán ghi xuống mục
-- đơn bán). Không có bảng liên kết thuần dữ liệu gốc (lịch sử mua tính từ chứng từ).
-- -----------------------------------------------------------------------------

create function public.delete_vendor(p_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
  v_doc  text;
begin
  perform public.require_permission('vendor.delete');
  select v.name into v_name from public.vendors v where v.id = p_id for update;
  if not found then
    raise exception 'Không tìm thấy người bán';
  end if;

  select coalesce(
    (select po.po_number from public.purchases po where po.vendor_id = p_id order by po.po_number limit 1),
    (select so.so_number from public.order_item_costs c
       join public.order_items oi on oi.id = c.order_item_id
       join public.sales_orders so on so.id = oi.sales_order_id
     where c.vendor_id = p_id order by so.so_number limit 1))
  into v_doc;
  if v_doc is not null then
    raise exception 'Người bán "%" đã có trong chứng từ % nên không xoá được; hãy chuyển sang ngừng dùng', v_name, v_doc;
  end if;

  begin
    perform pg_catalog.set_config('app.trusted_write', 'on', true);

    insert into public.audit_logs (table_name, record_id, action, old_data, changed_by)
    select 'vendors', v.id::text, 'DELETE', to_jsonb(v), (select auth.uid())
    from public.vendors v where v.id = p_id;

    delete from public.vendors where id = p_id;

    perform pg_catalog.set_config('app.trusted_write', 'off', true);
  exception when foreign_key_violation then
    raise exception 'Dữ liệu này đang được chứng từ khác dùng nên không xoá được; hãy ngừng sử dụng thay vì xoá';
  end;
  return v_name;
end;
$$;
revoke execute on function public.delete_vendor(uuid) from public, anon;
grant execute on function public.delete_vendor(uuid) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 6. Xoá đơn vị vận chuyển
-- Được tham chiếu bởi: batches (chuyến hàng, kể cả đã huỷ) và cài đặt default_carrier_id.
-- -----------------------------------------------------------------------------

create function public.delete_carrier(p_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
  v_doc  text;
begin
  perform public.require_permission('carrier.delete');
  select c.name into v_name from public.carriers c where c.id = p_id for update;
  if not found then
    raise exception 'Không tìm thấy đơn vị vận chuyển';
  end if;

  -- Khoá dòng cài đặt để không ai đặt đơn vị này làm mặc định trong lúc đang xoá.
  perform 1 from public.app_settings s where s.key = 'default_carrier_id' for update;
  if lower(btrim(coalesce(public.setting_text('default_carrier_id'), ''))) = p_id::text then
    raise exception 'Đơn vị vận chuyển "%" đang là đơn vị mặc định để ước tính cước; hãy chọn đơn vị mặc định khác trước khi xoá', v_name;
  end if;

  select b.code into v_doc from public.batches b where b.carrier_id = p_id order by b.code limit 1;
  if v_doc is not null then
    raise exception 'Đơn vị vận chuyển "%" đã có trong chuyến hàng % nên không xoá được; hãy chuyển sang ngừng dùng', v_name, v_doc;
  end if;

  begin
    perform pg_catalog.set_config('app.trusted_write', 'on', true);

    insert into public.audit_logs (table_name, record_id, action, old_data, changed_by)
    select 'carriers', c.id::text, 'DELETE', to_jsonb(c), (select auth.uid())
    from public.carriers c where c.id = p_id;

    delete from public.carriers where id = p_id;

    perform pg_catalog.set_config('app.trusted_write', 'off', true);
  exception when foreign_key_violation then
    raise exception 'Dữ liệu này đang được chứng từ khác dùng nên không xoá được; hãy ngừng sử dụng thay vì xoá';
  end;
  return v_name;
end;
$$;
revoke execute on function public.delete_carrier(uuid) from public, anon;
grant execute on function public.delete_carrier(uuid) to authenticated, service_role;
