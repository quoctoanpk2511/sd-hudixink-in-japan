-- =============================================================================
-- 0300 · Chứng từ: đơn hàng, giá vốn, phiếu mua, đợt vận chuyển, thanh toán
-- (tương đương VA01 / ME21N / VL01N+VT01N / F-28 trong SAP)
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Đợt vận chuyển (Batch / Shipment)
-- -----------------------------------------------------------------------------

create table public.batches (
  id                       uuid primary key default gen_random_uuid(),
  code                     text not null unique,
  name                     text,
  carrier_id               uuid references public.carriers (id),
  tracking_no              text,
  ship_date                date,
  eta                      date,
  arrived_date             date,
  -- Sao từ carrier khi tạo đợt, sửa được riêng cho đợt.
  weight_basis             text not null default 'actual' check (weight_basis in ('actual', 'volumetric', 'max')),
  volumetric_divisor       int not null default 6000 check (volumetric_divisor > 0),
  rate_per_kg              numeric(14, 2) check (rate_per_kg >= 0),
  rate_currency            text not null default 'VND' check (rate_currency in ('VND', 'JPY')),
  min_fee                  numeric(14, 2) check (min_fee >= 0),
  fx_rate_jpy_vnd          numeric(10, 4) check (fx_rate_jpy_vnd > 0),
  shipping_calculated_vnd  numeric(14, 0) check (shipping_calculated_vnd >= 0),
  shipping_actual_vnd      numeric(14, 0) check (shipping_actual_vnd >= 0),
  allocation_method        text not null default 'by_weight' check (allocation_method in ('by_weight', 'by_qty', 'manual')),
  status                   text not null default 'COLLECTING'
    check (status in ('COLLECTING', 'SHIPPED', 'ARRIVED', 'CLOSED', 'CANCELLED')),
  note                     text,
  created_by               uuid references public.profiles (id) default auth.uid(),
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now()
);
comment on column public.batches.fx_rate_jpy_vnd is 'Snapshot tỷ giá khi nhập cước bằng JPY.';
comment on column public.batches.shipping_actual_vnd is 'Cước thực tế bên vận chuyển báo; phân bổ luôn dùng số này.';

create trigger batches_set_updated_at
  before update on public.batches
  for each row execute function public.set_updated_at();

create table public.batch_parcels (
  id          uuid primary key default gen_random_uuid(),
  batch_id    uuid not null references public.batches (id) on delete cascade,
  label       text,
  weight_kg   numeric(8, 3) not null check (weight_kg > 0),
  length_cm   numeric(6, 1) check (length_cm > 0),
  width_cm    numeric(6, 1) check (width_cm > 0),
  height_cm   numeric(6, 1) check (height_cm > 0)
);
create index batch_parcels_batch_idx on public.batch_parcels (batch_id);

create table public.batch_costs (
  id          uuid primary key default gen_random_uuid(),
  batch_id    uuid not null references public.batches (id) on delete cascade,
  type        text not null check (type in ('packing', 'customs', 'other')),
  amount_vnd  numeric(14, 0) not null check (amount_vnd >= 0),
  note        text,
  created_at  timestamptz not null default now()
);
comment on table public.batch_costs is 'Đóng gói, hải quan (mặc định không có), chi phí khác của đợt.';
create index batch_costs_batch_idx on public.batch_costs (batch_id);

-- -----------------------------------------------------------------------------
-- Đơn hàng (Sales Order)
-- -----------------------------------------------------------------------------

create table public.sales_orders (
  id           uuid primary key default gen_random_uuid(),
  so_number    text not null unique,
  customer_id  uuid not null references public.customers (id),
  address_id   uuid references public.customer_addresses (id),
  order_date   date not null default current_date,
  channel      text not null default 'zalo' check (channel in ('zalo', 'facebook', 'direct', 'other')),
  owner_id     uuid references public.profiles (id) default auth.uid(),
  deposit_pct  numeric(5, 2) not null default coalesce(public.setting_numeric('default_deposit_pct'), 0)
    check (deposit_pct between 0 and 100),
  status       text not null default 'OPEN' check (status in ('OPEN', 'COMPLETED', 'CANCELLED')),
  note         text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index sales_orders_customer_idx on public.sales_orders (customer_id, order_date desc);

create trigger sales_orders_set_updated_at
  before update on public.sales_orders
  for each row execute function public.set_updated_at();

create table public.order_items (
  id              uuid primary key default gen_random_uuid(),
  sales_order_id  uuid not null references public.sales_orders (id) on delete restrict,
  line_no         int not null check (line_no > 0),
  requested_text  text not null,
  variant_id      uuid references public.product_variants (id),
  qty             numeric(10, 2) not null default 1 check (qty > 0),
  -- Trạng thái hàng (logistics) — PLAN §3.2.1
  status          text not null default 'WISHLIST' check (status in (
                    'WISHLIST', 'CONFIRMED', 'PURCHASED', 'OUT_OF_STOCK', 'PACKED', 'SHIPPED',
                    'ARRIVED_VN', 'DELIVERED', 'COMPLETED', 'CANCELLED', 'RETURNED')),
  -- Trạng thái giá (pricing) — PLAN §3.2.2
  price_status    text not null default 'NOT_PRICED'
    check (price_status in ('NOT_PRICED', 'QUOTED', 'ACCEPTED', 'REJECTED')),
  unit_price_vnd  numeric(14, 0) check (unit_price_vnd >= 0),
  quoted_at       timestamptz,
  quoted_by       uuid references public.profiles (id),
  accepted_at     timestamptz,
  accepted_by     uuid references public.profiles (id),
  accept_note     text,
  batch_id        uuid references public.batches (id),
  needs_review    boolean not null default false,
  review_reason   text,
  note            text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (sales_order_id, line_no),
  constraint order_items_variant_required check (status in ('WISHLIST', 'CANCELLED') or variant_id is not null),
  constraint order_items_price_when_quoted check (price_status in ('NOT_PRICED', 'REJECTED') or unit_price_vnd is not null),
  constraint order_items_accepted_before_delivery check (
    status not in ('DELIVERED', 'COMPLETED') or price_status = 'ACCEPTED')
);
comment on column public.order_items.requested_text is 'Lời khách gốc, ví dụ "1 kem mắt elixir".';
create index order_items_order_idx on public.order_items (sales_order_id);
create index order_items_batch_idx on public.order_items (batch_id);
create index order_items_status_idx on public.order_items (status, price_status);

create trigger order_items_set_updated_at
  before update on public.order_items
  for each row execute function public.set_updated_at();

-- Giá vốn & chi phí của dòng đơn: tách bảng để RLS ẩn được với người thiếu quyền finance.view_cost.
create table public.order_item_costs (
  order_item_id             uuid primary key references public.order_items (id) on delete cascade,
  -- Snapshot từ phiếu mua
  unit_cost_jpy             numeric(12, 0) check (unit_cost_jpy >= 0),
  fx_rate_jpy_vnd           numeric(10, 4) check (fx_rate_jpy_vnd > 0),
  purchase_date             date,
  vendor_id                 uuid references public.vendors (id),
  -- Dùng để gợi ý giá (PLAN §3.8)
  est_unit_shipping_vnd     numeric(14, 0) check (est_unit_shipping_vnd >= 0),
  est_unit_packing_vnd      numeric(14, 0) check (est_unit_packing_vnd >= 0),
  markup_pct                numeric(5, 2) check (markup_pct >= 0),
  suggested_unit_price_vnd  numeric(14, 0) check (suggested_unit_price_vnd >= 0),
  -- Phân bổ thực tế từ đợt
  unit_shipping_vnd         numeric(14, 0) check (unit_shipping_vnd >= 0),
  unit_packing_vnd          numeric(14, 0) check (unit_packing_vnd >= 0),
  unit_other_vnd            numeric(14, 0) check (unit_other_vnd >= 0),
  shipping_override         boolean not null default false,
  updated_at                timestamptz not null default now()
);

create trigger order_item_costs_set_updated_at
  before update on public.order_item_costs
  for each row execute function public.set_updated_at();

-- Lịch sử trạng thái + giá của dòng đơn
create table public.order_item_history (
  id             bigint generated always as identity primary key,
  order_item_id  uuid not null references public.order_items (id) on delete cascade,
  field          text not null,
  old_value      text,
  new_value      text,
  changed_by     uuid references public.profiles (id),
  changed_at     timestamptz not null default now(),
  note           text
);
create index order_item_history_item_idx on public.order_item_history (order_item_id, changed_at desc);

create or replace function public.log_order_item_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if new.status is distinct from old.status then
    insert into public.order_item_history (order_item_id, field, old_value, new_value, changed_by)
    values (new.id, 'status', old.status, new.status, v_uid);
  end if;
  if new.price_status is distinct from old.price_status then
    insert into public.order_item_history (order_item_id, field, old_value, new_value, changed_by)
    values (new.id, 'price_status', old.price_status, new.price_status, v_uid);
  end if;
  if new.unit_price_vnd is distinct from old.unit_price_vnd then
    insert into public.order_item_history (order_item_id, field, old_value, new_value, changed_by)
    values (new.id, 'unit_price_vnd', old.unit_price_vnd::text, new.unit_price_vnd::text, v_uid);
  end if;
  if new.batch_id is distinct from old.batch_id then
    insert into public.order_item_history (order_item_id, field, old_value, new_value, changed_by)
    values (new.id, 'batch_id', old.batch_id::text, new.batch_id::text, v_uid);
  end if;
  return new;
end;
$$;

create trigger order_items_log_change
  after update on public.order_items
  for each row execute function public.log_order_item_change();

-- -----------------------------------------------------------------------------
-- Phiếu mua (Purchase) ở Nhật
-- -----------------------------------------------------------------------------

create table public.purchases (
  id               uuid primary key default gen_random_uuid(),
  po_number        text not null unique,
  vendor_id        uuid references public.vendors (id),
  purchase_date    date not null default current_date,
  -- Snapshot tỷ giá hiện hành lúc tạo phiếu (PLAN §3.7)
  fx_rate_jpy_vnd  numeric(10, 4) not null default public.current_fx_rate() check (fx_rate_jpy_vnd > 0),
  receipt_url      text,
  status           text not null default 'OPEN' check (status in ('OPEN', 'CANCELLED')),
  note             text,
  created_by       uuid references public.profiles (id) default auth.uid(),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create trigger purchases_set_updated_at
  before update on public.purchases
  for each row execute function public.set_updated_at();

create table public.purchase_items (
  id             uuid primary key default gen_random_uuid(),
  purchase_id    uuid not null references public.purchases (id) on delete cascade,
  order_item_id  uuid references public.order_items (id),
  variant_id     uuid references public.product_variants (id),
  qty            numeric(10, 2) not null check (qty > 0),
  unit_cost_jpy  numeric(12, 0) not null check (unit_cost_jpy >= 0)
);
create index purchase_items_purchase_idx on public.purchase_items (purchase_id);
create index purchase_items_order_item_idx on public.purchase_items (order_item_id);

-- -----------------------------------------------------------------------------
-- Thanh toán (cọc / thanh toán / hoàn tiền) — luôn VND
-- -----------------------------------------------------------------------------

create table public.payments (
  id           uuid primary key default gen_random_uuid(),
  customer_id  uuid not null references public.customers (id),
  paid_at      timestamptz not null default now(),
  amount_vnd   numeric(14, 0) not null check (amount_vnd > 0),
  kind         text not null default 'payment' check (kind in ('deposit', 'payment', 'refund')),
  method       text not null default 'bank_transfer' check (method in ('cash', 'bank_transfer', 'momo', 'other')),
  reference    text,
  note         text,
  status       text not null default 'POSTED' check (status in ('POSTED', 'CANCELLED')),
  created_by   uuid references public.profiles (id) default auth.uid(),
  created_at   timestamptz not null default now()
);
create index payments_customer_idx on public.payments (customer_id, paid_at desc);

create table public.payment_allocations (
  payment_id      uuid not null references public.payments (id) on delete cascade,
  sales_order_id  uuid not null references public.sales_orders (id),
  amount_vnd      numeric(14, 0) not null check (amount_vnd > 0),
  primary key (payment_id, sales_order_id)
);

-- -----------------------------------------------------------------------------
-- Audit log cho chứng từ
-- -----------------------------------------------------------------------------

create trigger sales_orders_audit after insert or update or delete on public.sales_orders
  for each row execute function public.audit_trigger();
create trigger order_item_costs_audit after insert or update or delete on public.order_item_costs
  for each row execute function public.audit_trigger();
create trigger purchases_audit after insert or update or delete on public.purchases
  for each row execute function public.audit_trigger();
create trigger batches_audit after insert or update or delete on public.batches
  for each row execute function public.audit_trigger();
create trigger payments_audit after insert or update or delete on public.payments
  for each row execute function public.audit_trigger();
create trigger user_roles_audit after insert or update or delete on public.user_roles
  for each row execute function public.audit_trigger();
