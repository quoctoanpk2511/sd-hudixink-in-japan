-- =============================================================================
-- Giai đoạn 2 · Công nợ theo khách + VietQR (PLAN §3.9)
--
-- 1. Cài đặt tài khoản nhận tiền cho mã VietQR (để trống: người dùng chưa cung cấp).
--    RLS sẵn có của app_settings: ai đăng nhập cũng đọc được, ghi cần settings.write.
-- 2. v_customer_ledger: sổ chi tiết công nợ theo khách, mỗi sự kiện một dòng.
--    Bất biến: Σ (debit_vnd − credit_vnd) theo khách = v_customer_balance.balance_vnd.
-- 3. v_customer_balance: thêm cột (chỉ nối vào cuối) last_payment_at, last_delivery_at,
--    oldest_unpaid_delivery_at (FIFO).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Cài đặt VietQR
-- -----------------------------------------------------------------------------

insert into public.app_settings (key, value, description) values
  ('bank_bin',               'null',  'Mã BIN ngân hàng nhận tiền (VietQR)'),
  ('bank_account_no',        'null',  'Số tài khoản nhận tiền (VietQR)'),
  ('bank_account_name',      'null',  'Tên chủ tài khoản nhận tiền: IN HOA, không dấu (VietQR)'),
  ('payment_content_prefix', '"HDX"', 'Tiền tố nội dung chuyển khoản trên mã VietQR')
on conflict (key) do nothing;

-- Kiểm tra định dạng (trigger riêng, không thay validate_app_setting đã có).
-- NULL JSON hoặc "" = chưa cấu hình (UI ẩn mã QR).
create or replace function public.validate_payment_setting()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v text;
begin
  if new.key not in ('bank_bin', 'bank_account_no', 'bank_account_name', 'payment_content_prefix') then
    return new;
  end if;
  if jsonb_typeof(new.value) = 'null' then
    return new;
  end if;
  if jsonb_typeof(new.value) <> 'string' then
    raise exception 'Cài đặt "%" phải là chuỗi hoặc null', new.key;
  end if;
  v := new.value #>> '{}';
  -- "" = đã xoá / chưa cấu hình (PostgREST không ghi được JSON null), trừ tiền tố luôn phải có.
  if v = '' and new.key <> 'payment_content_prefix' then
    return new;
  end if;
  if (new.key = 'bank_bin' and v !~ '^[0-9]{6}$')
     or (new.key = 'bank_account_no' and v !~ '^[0-9A-Za-z]{1,19}$')
     or (new.key = 'bank_account_name' and v !~ '^[A-Z0-9 ]{1,50}$')
     or (new.key = 'payment_content_prefix' and v !~ '^[A-Z0-9]{1,10}$') then
    raise exception 'Giá trị % không hợp lệ cho cài đặt "%"', new.value, new.key
      using hint = case new.key
        when 'bank_bin' then 'Mã BIN NAPAS gồm 6 chữ số'
        when 'bank_account_no' then 'Số tài khoản chỉ gồm chữ / số, tối đa 19 ký tự'
        when 'bank_account_name' then 'Tên chủ tài khoản viết IN HOA, không dấu, tối đa 50 ký tự'
        else 'Tiền tố gồm chữ IN HOA / số, tối đa 10 ký tự'
      end;
  end if;
  return new;
end;
$$;

revoke execute on function public.validate_payment_setting() from public, anon;

create trigger app_settings_validate_payment
  before insert or update on public.app_settings
  for each row execute function public.validate_payment_setting();

-- -----------------------------------------------------------------------------
-- 2. Sổ chi tiết công nợ
-- Giao hàng: cùng bộ lọc với v_customer_balance.delivered_vnd (ACCEPTED, DELIVERED / COMPLETED).
--   entry_at = lần đầu dòng chuyển sang DELIVERED (order_item_history), không có thì updated_at.
-- Thanh toán: chỉ POSTED (cùng v_customer_balance.paid_vnd). Cọc / thanh toán ghi Có,
--   hoàn tiền ghi Nợ.
-- Thiếu payment.read: không trả dòng nào (order.read một mình không đủ để xem công nợ).
-- -----------------------------------------------------------------------------

create view public.v_customer_ledger
with (security_invoker = true)
as
with delivered_at as (
  select h.order_item_id, min(h.changed_at) as delivered_at
  from public.order_item_history h
  where h.field = 'status' and h.new_value = 'DELIVERED'
  group by h.order_item_id
),
deliveries as (
  select
    so.customer_id,
    coalesce(d.delivered_at, oi.updated_at) as entry_at,
    'delivery'::text as kind,
    oi.id as ref_id,
    so.id as sales_order_id,
    so.so_number,
    oi.line_no,
    coalesce(
      p.name_vi || coalesce(' · ' || nullif(pv.label, 'Mặc định'), ''),
      oi.requested_text) as description,
    oi.qty,
    (oi.qty * oi.unit_price_vnd)::numeric(14, 0) as debit_vnd,
    0::numeric(14, 0) as credit_vnd,
    null::text as method
  from public.order_items oi
  join public.sales_orders so on so.id = oi.sales_order_id
  left join delivered_at d on d.order_item_id = oi.id
  left join public.product_variants pv on pv.id = oi.variant_id
  left join public.products p on p.id = pv.product_id
  where oi.price_status = 'ACCEPTED'
    and oi.status in ('DELIVERED', 'COMPLETED')
),
payments as (
  select
    pm.customer_id,
    pm.paid_at as entry_at,
    pm.kind,
    pm.id as ref_id,
    so.id as sales_order_id,
    so.so_number,
    null::int as line_no,
    coalesce(
      nullif(concat_ws(' · ', nullif(btrim(pm.reference), ''), nullif(btrim(pm.note), '')), ''),
      case pm.method
        when 'cash' then 'Tiền mặt'
        when 'bank_transfer' then 'Chuyển khoản'
        when 'momo' then 'MoMo'
        else 'Khác'
      end) as description,
    null::numeric(10, 2) as qty,
    (case when pm.kind = 'refund' then pm.amount_vnd else 0 end)::numeric(14, 0) as debit_vnd,
    (case when pm.kind = 'refund' then 0 else pm.amount_vnd end)::numeric(14, 0) as credit_vnd,
    pm.method
  from public.payments pm
  left join lateral (
    select count(*) as n, (array_agg(pa.sales_order_id))[1] as sales_order_id
    from public.payment_allocations pa
    where pa.payment_id = pm.id
  ) a on true
  left join public.sales_orders so on so.id = a.sales_order_id and a.n = 1
  where pm.status = 'POSTED'
)
select e.*
from (
  select * from deliveries
  union all
  select * from payments
) e
where (select public.has_permission('payment.read'));

comment on view public.v_customer_ledger is
  'Sổ chi tiết công nợ theo khách (PLAN §3.9). Σ(debit_vnd − credit_vnd) = v_customer_balance.balance_vnd. Cần payment.read.';

-- -----------------------------------------------------------------------------
-- 3. v_customer_balance: giữ nguyên 8 cột cũ (tên, thứ tự, kiểu), nối thêm 3 cột.
-- Quyền không đổi: vẫn chỉ dựa vào RLS của bảng nguồn (security_invoker).
-- -----------------------------------------------------------------------------

create or replace view public.v_customer_balance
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
    sum(case when p.kind = 'refund' then -p.amount_vnd else p.amount_vnd end) as paid_vnd,
    max(p.paid_at) filter (where p.kind <> 'refund') as last_payment_at
  from public.payments p
  where p.status = 'POSTED'
  group by p.customer_id
),
orders as (
  select so.customer_id, count(*) as order_count
  from public.sales_orders so
  where so.status <> 'CANCELLED'
  group by so.customer_id
),
delivered_at as (
  select h.order_item_id, min(h.changed_at) as delivered_at
  from public.order_item_history h
  where h.field = 'status' and h.new_value = 'DELIVERED'
  group by h.order_item_id
),
delivery_events as (
  select
    so.customer_id,
    oi.id,
    coalesce(d.delivered_at, oi.updated_at) as entry_at,
    oi.qty * oi.unit_price_vnd as amount_vnd
  from public.order_items oi
  join public.sales_orders so on so.id = oi.sales_order_id
  left join delivered_at d on d.order_item_id = oi.id
  where oi.price_status = 'ACCEPTED'
    and oi.status in ('DELIVERED', 'COMPLETED')
),
delivery_fifo as (
  select
    e.customer_id,
    e.entry_at,
    sum(e.amount_vnd) over (
      partition by e.customer_id order by e.entry_at, e.id
      rows between unbounded preceding and current row) as cumulative_vnd
  from delivery_events e
),
deliveries as (
  select
    f.customer_id,
    max(f.entry_at) as last_delivery_at,
    -- FIFO: tiền đã trả trừ dần vào lần giao sớm nhất; lần giao đầu tiên mà luỹ kế vượt
    -- số đã trả là lần giao cũ nhất còn nợ. Nợ ≤ 0 thì không có dòng nào thoả → NULL.
    min(f.entry_at) filter (where f.cumulative_vnd > coalesce(pd.paid_vnd, 0)) as oldest_unpaid_delivery_at
  from delivery_fifo f
  left join paid pd on pd.customer_id = f.customer_id
  group by f.customer_id
)
select
  c.id as customer_id,
  c.code,
  c.name,
  coalesce(i.ordered_vnd, 0) as ordered_vnd,
  coalesce(i.delivered_vnd, 0) as delivered_vnd,
  coalesce(pd.paid_vnd, 0) as paid_vnd,
  coalesce(i.delivered_vnd, 0) - coalesce(pd.paid_vnd, 0) as balance_vnd,
  coalesce(o.order_count, 0)::int as order_count,
  pd.last_payment_at,
  dv.last_delivery_at,
  dv.oldest_unpaid_delivery_at
from public.customers c
left join items i on i.customer_id = c.id
left join paid pd on pd.customer_id = c.id
left join orders o on o.customer_id = c.id
left join deliveries dv on dv.customer_id = c.id;

-- Quyền trên view: giống các view khác (default privileges của schema public; RLS bảng nguồn
-- áp qua security_invoker). anon không có quyền xem gì vì RLS chỉ mở cho authenticated.
revoke all on public.v_customer_ledger from anon;
grant select on public.v_customer_ledger to authenticated, service_role;
