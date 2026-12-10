-- =============================================================================
-- Nhật ký thao tác (/admin/audit, PLAN §3.11): ghi thêm thay đổi phân quyền và tài khoản.
-- Trước đây chỉ ghi đơn, giá vốn, phiếu mua, đợt, thanh toán và vai trò của người dùng.
-- =============================================================================

create trigger role_permissions_audit after insert or update or delete on public.role_permissions
  for each row execute function public.audit_trigger();

-- Chỉ ghi khi khoá / mở tài khoản hoặc đổi tên, vùng; không ghi khi đổi ngôn ngữ giao diện.
create trigger profiles_audit after update on public.profiles
  for each row
  when (old.is_active is distinct from new.is_active
     or old.full_name is distinct from new.full_name
     or old.region is distinct from new.region)
  execute function public.audit_trigger();

create index audit_logs_changed_at_idx on public.audit_logs (changed_at desc, id desc);
