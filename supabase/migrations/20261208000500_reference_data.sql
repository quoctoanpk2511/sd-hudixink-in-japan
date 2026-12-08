-- =============================================================================
-- 0500 · Dữ liệu tham chiếu cần cho cả production:
-- quyền, vai trò hệ thống, phân quyền mặc định, cài đặt mặc định, number range, danh mục.
-- Mã quyền phải khớp src/lib/permissions.ts.
-- =============================================================================

insert into public.permissions (code, module, description) values
  ('product.read',        'product',  'Xem sản phẩm'),
  ('product.write',       'product',  'Tạo / sửa sản phẩm, biến thể, bí danh, thương hiệu'),
  ('customer.read',       'customer', 'Xem khách hàng'),
  ('customer.write',      'customer', 'Tạo / sửa khách hàng'),
  ('vendor.write',        'vendor',   'Tạo / sửa người bán'),
  ('carrier.write',       'carrier',  'Tạo / sửa đơn vị vận chuyển'),
  ('order.read',          'order',    'Xem đơn hàng'),
  ('order.create',        'order',    'Tạo đơn hàng'),
  ('order.update',        'order',    'Sửa đơn hàng'),
  ('order.cancel',        'order',    'Huỷ dòng / đơn hàng'),
  ('purchase.write',      'purchase', 'Tạo phiếu mua, nhập giá vốn'),
  ('batch.write',         'batch',    'Quản lý đợt, thùng, chi phí'),
  ('batch.close',         'batch',    'Đóng sổ đợt'),
  ('status.jp',           'status',   'Chuyển trạng thái Đã mua / Đóng gói / Đã chuyển'),
  ('status.vn',           'status',   'Chuyển trạng thái Đã về VN / Đã giao'),
  ('quote.write',         'quote',    'Chốt giá bán, báo giá'),
  ('quote.accept',        'quote',    'Ghi nhận khách đồng ý / từ chối'),
  ('finance.view_cost',   'finance',  'Xem giá vốn, tỷ giá, giá gợi ý'),
  ('finance.view_profit', 'finance',  'Xem lợi nhuận, biên lợi nhuận'),
  ('payment.read',        'payment',  'Xem thanh toán, công nợ'),
  ('payment.write',       'payment',  'Ghi nhận cọc / thanh toán'),
  ('report.revenue',      'report',   'Báo cáo doanh thu'),
  ('report.profit',       'report',   'Báo cáo lợi nhuận'),
  ('settings.fx',         'settings', 'Sửa tỷ giá hiện hành'),
  ('settings.write',      'settings', 'Sửa các cài đặt mặc định'),
  ('user.manage',         'admin',    'Quản lý người dùng, gán vai trò'),
  ('role.manage',         'admin',    'Tạo vai trò, gán quyền cho vai trò');

insert into public.roles (code, name, description, is_system) values
  ('super_admin', 'Super Admin', 'Chủ hệ thống, toàn quyền', true),
  ('admin_jp',    'Admin JP',    'Phụ trách mua hàng và gửi hàng ở Nhật', true),
  ('admin_vn',    'Admin VN',    'Phụ trách bán hàng, báo giá, giao hàng ở Việt Nam', true);

-- super_admin luôn có mọi quyền qua is_super_admin(); vẫn gán tường minh để dễ nhìn.
insert into public.role_permissions (role_id, permission_code)
select r.id, p.code
from public.roles r
cross join public.permissions p
where r.code = 'super_admin';

insert into public.role_permissions (role_id, permission_code)
select r.id, p.code
from public.roles r
join (values
  ('product.read'), ('product.write'), ('customer.read'),
  ('vendor.write'), ('carrier.write'), ('order.read'),
  ('purchase.write'), ('batch.write'), ('status.jp'),
  ('finance.view_cost'), ('settings.fx')
) as p(code) on true
where r.code = 'admin_jp';

insert into public.role_permissions (role_id, permission_code)
select r.id, p.code
from public.roles r
join (values
  ('product.read'), ('product.write'), ('customer.read'), ('customer.write'),
  ('order.read'), ('order.create'), ('order.update'), ('order.cancel'),
  ('status.vn'), ('quote.write'), ('quote.accept'), ('finance.view_cost'),
  ('payment.read'), ('payment.write'), ('report.revenue')
) as p(code) on true
where r.code = 'admin_vn';

-- Cài đặt mặc định (PLAN §3.11, §10). Trigger ghi lịch sử với changed_by = NULL (hệ thống).
insert into public.app_settings (key, value, description) values
  ('fx_rate_jpy_vnd',              '170',               'Tỷ giá hiện hành: 1 JPY = ? VND. Admin JP sửa được.'),
  ('default_markup_pct',           '20',                '% lãi mặc định khi gợi ý giá'),
  ('price_rounding_vnd',           '5000',              'Làm tròn lên giá gợi ý (VND)'),
  ('default_packing_per_unit_vnd', '10000',             'Chi phí đóng gói ước tính mỗi sản phẩm (VND)'),
  ('default_deposit_pct',          '0',                 '% cọc mặc định khi tạo đơn'),
  ('default_carrier_id',           'null',              'Đơn vị vận chuyển mặc định để ước tính cước'),
  ('default_weight_basis',         '"actual"',          'Cách tính cân mặc định cho đơn vị vận chuyển mới'),
  ('default_volumetric_divisor',   '6000',              'Hệ số quy đổi thể tích mặc định'),
  ('default_allocation_method',    '"by_weight"',       'Cách phân bổ chi phí đợt mặc định'),
  ('quote_reminder_days',          '3',                 'Nhắc lại báo giá chưa có phản hồi sau N ngày'),
  ('currency_display',             '"VND"',             'Hiển thị tiền: VND đầy đủ');

insert into public.number_range_objects (object, prefix, pad, yearly, description) values
  ('sales_order', 'SO',  4, true,  'Đơn hàng'),
  ('purchase',    'PO',  4, true,  'Phiếu mua'),
  ('batch',       'BT',  2, true,  'Đợt vận chuyển'),
  ('product',     'MAT', 6, false, 'Sản phẩm'),
  ('variant',     'VAR', 6, false, 'Biến thể sản phẩm'),
  ('customer',    'C',   4, false, 'Khách hàng'),
  ('vendor',      'V',   3, false, 'Người bán'),
  ('carrier',     'CR',  3, false, 'Đơn vị vận chuyển');

insert into public.categories (code, name, name_ja, sort_order) values
  ('cosmetics',   'Mỹ phẩm',              '化粧品',       10),
  ('supplements', 'Thực phẩm chức năng',  'サプリメント', 20),
  ('otc',         'Thuốc không kê đơn',   '医薬品',       30),
  ('food',        'Thực phẩm',            '食品',         40),
  ('other',       'Khác',                 'その他',       90);
