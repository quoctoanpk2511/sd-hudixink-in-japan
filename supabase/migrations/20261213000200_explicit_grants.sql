-- =============================================================================
-- Cấp quyền tường minh cho bảng / view.
--
-- Từ 2026-05-30, project Supabase mới không còn tự cấp quyền trên bảng của schema public cho anon /
-- authenticated / service_role. Các migration trước dựa vào quyền mặc định đó, nên trên project mới app sẽ
-- không đọc được dữ liệu. Migration này chạy được trên cả project cũ và mới.
--
-- Quyền ở đây chỉ mở cửa bảng; dòng nào xem / sửa được vẫn do RLS quyết định.
-- BẢNG / VIEW THÊM SAU NÀY phải tự `grant` trong migration của nó (db:check chạy với mặc định mới nên sẽ báo).
-- =============================================================================

grant usage on schema public to authenticated, service_role;

-- Người chưa đăng nhập không cần đọc bảng nào.
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;

-- Script tạo tài khoản và trang quản trị người dùng (khoá bí mật, chỉ phía server).
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

-- Bảng thường
grant select, insert, update, delete on
  public.app_settings, public.batch_costs, public.batch_parcels, public.batches, public.brands, public.carriers,
  public.categories, public.customer_addresses, public.customers, public.order_item_expiries,
  public.payment_allocations, public.payments, public.product_aliases, public.products, public.profiles,
  public.purchases, public.role_permissions, public.roles, public.sales_orders, public.user_roles, public.vendors
to authenticated;

-- Bảng khoá cột giá / giá vốn: quyền select theo cột đã cấp ở migration trước, KHÔNG cấp select cả bảng.
grant insert, update, delete on
  public.order_items, public.order_item_costs, public.product_variants, public.purchase_items
to authenticated;

-- Chỉ đọc (dữ liệu do trigger / migration ghi)
grant select on
  public.app_settings_history, public.audit_logs, public.number_range_objects, public.order_item_history,
  public.permissions
to authenticated;

-- View
grant select on
  public.v_batch_summary, public.v_customer_balance, public.v_customer_ledger, public.v_data_quality,
  public.v_item_expiry, public.v_order_item_details, public.v_order_item_financials, public.v_order_item_prices,
  public.v_order_item_suggested_prices, public.v_purchase_item_costs, public.v_quote_queue, public.v_quote_waiting,
  public.v_sales_order_summary, public.v_variant_prices, public.v_variant_vendor_history
to authenticated;
