-- =============================================================================
-- 0100 · Foundation: tiện ích, phân quyền (RBAC), cài đặt, số chứng từ, audit log
-- =============================================================================

create extension if not exists pg_trgm with schema extensions;

-- -----------------------------------------------------------------------------
-- Tiện ích chung
-- -----------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- Người dùng & phân quyền (RBAC)
-- Vai trò KHÔNG viết cứng trong policy: policy chỉ gọi has_permission('<code>').
-- -----------------------------------------------------------------------------

create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text not null default '',
  phone       text,
  region      text check (region in ('JP', 'VN')),
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
comment on table public.profiles is 'Thông tin người dùng nội bộ, 1-1 với auth.users.';

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create table public.roles (
  id           uuid primary key default gen_random_uuid(),
  code         text not null unique check (code ~ '^[a-z][a-z0-9_]*$'),
  name         text not null,
  description  text,
  is_system    boolean not null default false,
  created_at   timestamptz not null default now()
);
comment on column public.roles.is_system is 'Vai trò hệ thống (seed sẵn), không xoá được.';

create table public.permissions (
  code         text primary key check (code ~ '^[a-z_]+\.[a-z_]+$'),
  module       text not null,
  description  text not null
);

create table public.role_permissions (
  role_id          uuid not null references public.roles (id) on delete cascade,
  permission_code  text not null references public.permissions (code) on delete cascade,
  primary key (role_id, permission_code)
);

create table public.user_roles (
  user_id     uuid not null references public.profiles (id) on delete cascade,
  role_id     uuid not null references public.roles (id) on delete restrict,
  granted_by  uuid references public.profiles (id),
  granted_at  timestamptz not null default now(),
  primary key (user_id, role_id)
);
create index user_roles_role_id_idx on public.user_roles (role_id);

-- Super Admin luôn có mọi quyền.
create or replace function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_roles ur
    join public.roles r on r.id = ur.role_id
    join public.profiles p on p.id = ur.user_id
    where ur.user_id = (select auth.uid())
      and r.code = 'super_admin'
      and p.is_active
  );
$$;

-- Danh sách mã quyền của người dùng hiện tại.
create or replace function public.current_permissions()
returns setof text
language sql
stable
security definer
set search_path = ''
as $$
  select p.code
  from public.permissions p
  where public.is_super_admin()
  union
  select rp.permission_code
  from public.user_roles ur
  join public.role_permissions rp on rp.role_id = ur.role_id
  join public.profiles pr on pr.id = ur.user_id
  where ur.user_id = (select auth.uid())
    and pr.is_active;
$$;

create or replace function public.has_permission(perm text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.current_permissions() c where c = perm);
$$;

-- Tạo profile khi có user mới trong auth.users.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, region)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
    nullif(new.raw_user_meta_data ->> 'region', '')
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Bảo vệ: không xoá vai trò hệ thống; không gỡ Super Admin cuối cùng.
create or replace function public.protect_system_roles()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.is_system then
    raise exception 'Không thể xoá vai trò hệ thống "%"', old.code;
  end if;
  return old;
end;
$$;

create trigger roles_protect_system
  before delete on public.roles
  for each row execute function public.protect_system_roles();

create or replace function public.protect_last_super_admin()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_super_role uuid;
begin
  select id into v_super_role from public.roles where code = 'super_admin';
  if old.role_id = v_super_role
     and (select count(*) from public.user_roles where role_id = v_super_role) <= 1 then
    raise exception 'Hệ thống phải còn ít nhất một Super Admin';
  end if;
  return old;
end;
$$;

create trigger user_roles_protect_last_super_admin
  before delete on public.user_roles
  for each row execute function public.protect_last_super_admin();

-- -----------------------------------------------------------------------------
-- Cài đặt hệ thống (app_settings) + lịch sử thay đổi
-- -----------------------------------------------------------------------------

create table public.app_settings (
  key          text primary key,
  value        jsonb not null,
  description  text,
  updated_by   uuid references public.profiles (id) default auth.uid(),
  updated_at   timestamptz not null default now()
);

create table public.app_settings_history (
  id          bigint generated always as identity primary key,
  key         text not null,
  old_value   jsonb,
  new_value   jsonb,
  changed_by  uuid references public.profiles (id),
  changed_at  timestamptz not null default now()
);
create index app_settings_history_key_idx on public.app_settings_history (key, changed_at desc);

create or replace function public.log_app_setting_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.value is not distinct from old.value then
    return new;
  end if;
  new.updated_at := now();
  new.updated_by := (select auth.uid());
  insert into public.app_settings_history (key, old_value, new_value, changed_by)
  values (
    new.key,
    case when tg_op = 'UPDATE' then old.value end,
    new.value,
    (select auth.uid())
  );
  return new;
end;
$$;

create trigger app_settings_log_change
  before insert or update on public.app_settings
  for each row execute function public.log_app_setting_change();

create or replace function public.setting_numeric(p_key text)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select (value #>> '{}')::numeric from public.app_settings where key = p_key;
$$;

-- Tỷ giá hiện hành (1 JPY = ? VND). Mặc định 170, Admin JP sửa được.
create or replace function public.current_fx_rate()
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.setting_numeric('fx_rate_jpy_vnd'), 170);
$$;

-- -----------------------------------------------------------------------------
-- Số chứng từ (number range), ví dụ SO-2026-0001
-- -----------------------------------------------------------------------------

create table public.number_range_objects (
  object       text primary key,
  prefix       text not null,
  pad          int not null default 4 check (pad between 2 and 8),
  yearly       boolean not null default true,
  description  text
);

create table public.number_ranges (
  object      text not null references public.number_range_objects (object),
  year        int not null,
  next_value  int not null default 1,
  primary key (object, year)
);

create or replace function public.next_document_number(p_object text)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_obj   public.number_range_objects;
  v_year  int;
  v_value int;
begin
  select * into v_obj from public.number_range_objects where object = p_object;
  if not found then
    raise exception 'Chưa khai báo number range cho "%"', p_object;
  end if;

  v_year := case when v_obj.yearly then extract(year from now())::int else 0 end;

  insert into public.number_ranges as nr (object, year, next_value)
  values (p_object, v_year, 2)
  on conflict (object, year) do update set next_value = nr.next_value + 1
  returning nr.next_value - 1 into v_value;

  return v_obj.prefix
    || case when v_obj.yearly then '-' || v_year::text else '' end
    || '-' || case
                 when length(v_value::text) >= v_obj.pad then v_value::text  -- vượt độ dài: không cắt số
                 else lpad(v_value::text, v_obj.pad, '0')
               end;
end;
$$;

-- -----------------------------------------------------------------------------
-- Audit log (gắn vào bảng chứng từ ở các migration sau)
-- -----------------------------------------------------------------------------

create table public.audit_logs (
  id          bigint generated always as identity primary key,
  table_name  text not null,
  record_id   text,
  action      text not null check (action in ('INSERT', 'UPDATE', 'DELETE')),
  old_data    jsonb,
  new_data    jsonb,
  changed_by  uuid,
  changed_at  timestamptz not null default now()
);
create index audit_logs_record_idx on public.audit_logs (table_name, record_id, changed_at desc);

create or replace function public.audit_trigger()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.audit_logs (table_name, record_id, action, old_data, new_data, changed_by)
  values (
    tg_table_name,
    coalesce(
      to_jsonb(coalesce(new, old)) ->> 'id',
      to_jsonb(coalesce(new, old)) ->> 'order_item_id',
      to_jsonb(coalesce(new, old)) ->> 'user_id'
    ),
    tg_op,
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end,
    (select auth.uid())
  );
  return coalesce(new, old);
end;
$$;
