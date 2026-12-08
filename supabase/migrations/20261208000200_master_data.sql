-- =============================================================================
-- 0200 · Master data: sản phẩm, khách hàng, người bán, đơn vị vận chuyển
-- (tương đương MM01 / XD01 / XK01 trong SAP)
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Sản phẩm
-- -----------------------------------------------------------------------------

create table public.categories (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique,
  name        text not null,
  name_ja     text,
  sort_order  int not null default 0,
  is_active   boolean not null default true
);

create table public.brands (
  id           uuid primary key default gen_random_uuid(),
  name         text not null unique,
  name_origin  text,
  is_active    boolean not null default true,
  created_at   timestamptz not null default now()
);

create table public.products (
  id                     uuid primary key default gen_random_uuid(),
  sku                    text not null unique,
  name_vi                text not null,
  name_origin            text,
  brand_id               uuid references public.brands (id),
  category_id            uuid references public.categories (id),
  uom                    text not null default 'cái',
  image_urls             text[] not null default '{}',
  source_url             text,
  shipping_restrictions  text[] not null default '{}'
    check (shipping_restrictions <@ array['liquid', 'aerosol', 'battery', 'medicine']::text[]),
  markup_pct             numeric(5, 2) check (markup_pct >= 0),
  is_active              boolean not null default true,
  note                   text,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);
comment on column public.products.markup_pct is '% lãi riêng; NULL = dùng % mặc định.';
create index products_brand_idx on public.products (brand_id);
create index products_name_trgm_idx on public.products using gin (name_vi extensions.gin_trgm_ops);

create trigger products_set_updated_at
  before update on public.products
  for each row execute function public.set_updated_at();

create table public.product_variants (
  id              uuid primary key default gen_random_uuid(),
  product_id      uuid not null references public.products (id) on delete cascade,
  variant_sku     text not null unique,
  label           text not null default 'Mặc định',
  jan_code        text,
  weight_g        int check (weight_g > 0),
  ref_cost_jpy    numeric(12, 0) check (ref_cost_jpy >= 0),
  last_price_vnd  numeric(14, 0) check (last_price_vnd >= 0),
  is_active       boolean not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (product_id, label)
);
comment on column public.product_variants.label is 'Ví dụ: "màu 999", "300ml", "210 viên".';
create index product_variants_product_idx on public.product_variants (product_id);
create unique index product_variants_jan_idx on public.product_variants (jan_code) where jan_code is not null;

create trigger product_variants_set_updated_at
  before update on public.product_variants
  for each row execute function public.set_updated_at();

create table public.product_aliases (
  id          uuid primary key default gen_random_uuid(),
  variant_id  uuid not null references public.product_variants (id) on delete cascade,
  alias       text not null check (alias = lower(btrim(alias)) and alias <> ''),
  unique (variant_id, alias)
);
comment on table public.product_aliases is 'Tên gọi khác để khớp đơn tự do, ví dụ "majorlica", "kcn elixir".';
create index product_aliases_trgm_idx on public.product_aliases using gin (alias extensions.gin_trgm_ops);

-- -----------------------------------------------------------------------------
-- Khách hàng (Sold-to / Ship-to)
-- -----------------------------------------------------------------------------

create table public.customers (
  id           uuid primary key default gen_random_uuid(),
  code         text not null unique,
  name         text not null,
  phone        text,
  zalo         text,
  facebook     text,
  group_code   text not null default 'retail' check (group_code in ('retail', 'wholesale', 'family')),
  markup_pct   numeric(5, 2) check (markup_pct >= 0),
  note         text,
  is_active    boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index customers_name_trgm_idx on public.customers using gin (name extensions.gin_trgm_ops);

create trigger customers_set_updated_at
  before update on public.customers
  for each row execute function public.set_updated_at();

create table public.customer_addresses (
  id           uuid primary key default gen_random_uuid(),
  customer_id  uuid not null references public.customers (id) on delete cascade,
  label        text not null default 'Nhà',
  recipient    text,
  phone        text,
  address      text not null,
  is_default   boolean not null default false,
  created_at   timestamptz not null default now()
);
create index customer_addresses_customer_idx on public.customer_addresses (customer_id);
create unique index customer_addresses_one_default_idx
  on public.customer_addresses (customer_id) where is_default;

-- -----------------------------------------------------------------------------
-- Người bán (Vendor) ở Nhật
-- -----------------------------------------------------------------------------

create table public.vendors (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique,
  name        text not null,
  type        text not null default 'store' check (type in ('store', 'online')),
  url         text,
  address     text,
  tax_free    boolean not null default false,
  note        text,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create trigger vendors_set_updated_at
  before update on public.vendors
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Đơn vị vận chuyển (Carrier)
-- -----------------------------------------------------------------------------

create table public.carriers (
  id                  uuid primary key default gen_random_uuid(),
  code                text not null unique,
  name                text not null,
  contact             text,
  rate_per_kg         numeric(14, 2) check (rate_per_kg >= 0),
  rate_currency       text not null default 'VND' check (rate_currency in ('VND', 'JPY')),
  weight_basis        text not null default 'actual' check (weight_basis in ('actual', 'volumetric', 'max')),
  volumetric_divisor  int not null default 6000 check (volumetric_divisor > 0),
  min_fee             numeric(14, 2) check (min_fee >= 0),
  lead_time_days      int check (lead_time_days >= 0),
  tracking_url_tpl    text,
  note                text,
  is_active           boolean not null default true,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
comment on column public.carriers.weight_basis is 'actual = cân thật (mặc định) · volumetric = cân quy đổi · max = lấy số lớn hơn';
comment on column public.carriers.min_fee is 'NULL = không có phí tối thiểu.';
comment on column public.carriers.tracking_url_tpl is 'Ví dụ: https://track.example.com/?no={tracking_no}';

create trigger carriers_set_updated_at
  before update on public.carriers
  for each row execute function public.set_updated_at();
