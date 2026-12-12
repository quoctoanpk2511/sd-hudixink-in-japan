-- =============================================================================
-- Xác minh email: profiles.email_verified_at + cài đặt bật / tắt (mặc định TẮT, chờ cấu hình SMTP).
-- Chỉ phía server (khoá bí mật) ghi được email_verified_at, sau khi Supabase Auth xác nhận mã.
-- =============================================================================

alter table public.profiles add column email_verified_at timestamptz;
comment on column public.profiles.email_verified_at is
  'Lúc người dùng xác minh email bằng mã. NULL = chưa; quản trị đặt lại mật khẩu thì về NULL.';

create function public.protect_email_verified()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.email_verified_at is distinct from old.email_verified_at and (select auth.uid()) is not null then
    raise exception 'Trạng thái xác minh email do hệ thống ghi';
  end if;
  return new;
end;
$$;
create trigger profiles_protect_email_verified before update on public.profiles
  for each row execute function public.protect_email_verified();

insert into public.app_settings (key, value, description) values
  ('email_enabled', 'false', 'Bật xác minh email khi đăng nhập và chức năng quên mật khẩu (cần SMTP)')
on conflict (key) do nothing;
