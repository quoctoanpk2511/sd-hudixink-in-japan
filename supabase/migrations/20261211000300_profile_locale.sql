-- =============================================================================
-- Ngôn ngữ giao diện (vi / en) ghi nhớ theo tài khoản
--
-- - profiles.locale: 'vi' (mặc định) hoặc 'en'. Mọi hồ sơ hiện có nhận 'vi'.
-- - profiles_select (using true) đã cho authenticated đọc mọi cột, không có
--   grant theo cột, nên getCurrentUser() đọc thêm locale được ngay.
-- - RPC set_my_locale(p_locale): người dùng chỉ đổi locale của CHÍNH MÌNH,
--   không đụng tới cột khác. Trigger protect_profile_fields (chặn đổi
--   is_active / region) và protect_last_active_super_admin_profile (chỉ chạy
--   khi update is_active) không chặn vì RPC chỉ ghi cột locale; updated_at
--   vẫn được cập nhật qua profiles_set_updated_at.
-- =============================================================================

alter table public.profiles
  add column locale text not null default 'vi'
    constraint profiles_locale_check check (locale in ('vi', 'en'));

comment on column public.profiles.locale is
  'Ngôn ngữ giao diện của người dùng: vi (mặc định) hoặc en. Đổi qua public.set_my_locale().';

create or replace function public.set_my_locale(p_locale text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Bạn cần đăng nhập để đổi ngôn ngữ giao diện';
  end if;

  if p_locale is null or p_locale not in ('vi', 'en') then
    raise exception 'Ngôn ngữ không hợp lệ: "%". Chỉ chấp nhận vi hoặc en', coalesce(p_locale, 'null');
  end if;

  update public.profiles
     set locale = p_locale
   where id = v_uid
     and locale is distinct from p_locale;
end;
$$;

comment on function public.set_my_locale(text) is
  'Đổi ngôn ngữ giao diện (vi/en) của người đang đăng nhập. Chỉ ghi cột locale trên hồ sơ của chính mình.';

revoke execute on function public.set_my_locale(text) from public, anon;
grant execute on function public.set_my_locale(text) to authenticated, service_role;
