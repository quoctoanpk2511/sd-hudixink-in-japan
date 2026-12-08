import { can, type CurrentUser } from "@/lib/auth";
import { getSessionUser } from "./session";
import { NAV_GROUPS, type NavItem } from "@/lib/nav";
import { LogOut } from "lucide-react";
import { signOut } from "@/app/(auth)/login/actions";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { SidebarNav } from "./sidebar-nav";
import { MobileNav } from "./mobile-nav";
import type { NavEntry } from "./nav-icons";

function toEntry(item: NavItem): NavEntry {
  return { href: item.href, label: item.label, labelJa: item.labelJa, icon: item.icon };
}

function permittedItems(user: CurrentUser) {
  return NAV_GROUPS.flatMap((g) => g.items).filter((item) => can(user, item.permission));
}

/** Menu desktop đã lọc theo quyền. Đọc session nên phải nằm trong <Suspense>. */
export async function SidebarNavLoader() {
  const user = await getSessionUser();
  const groups = NAV_GROUPS.map((g) => ({
    label: g.label,
    items: g.items.filter((item) => can(user, item.permission)).map(toEntry),
  })).filter((g) => g.items.length > 0);
  return <SidebarNav groups={groups} />;
}

export function SidebarNavSkeleton() {
  return (
    <div className="flex flex-col gap-2 px-1" aria-hidden="true">
      {Array.from({ length: 7 }).map((_, i) => (
        <Skeleton key={i} className="h-10 bg-sidebar-hover/70" />
      ))}
    </div>
  );
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  return (parts.at(-1)?.[0] ?? "?").toUpperCase();
}

export async function UserCard() {
  const user = await getSessionUser();
  return (
    <div className="flex items-center gap-3 rounded-lg border border-white/10 bg-white/5 p-3">
      <span
        aria-hidden="true"
        className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary-soft font-serif text-sm font-semibold text-primary"
      >
        {initials(user.fullName)}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-white">{user.fullName}</p>
        <p className="truncate text-xs text-sidebar-muted">
          {user.roles.length ? user.roles.map((r) => r.name).join(", ") : user.email}
        </p>
      </div>
      <form action={signOut}>
        <button
          type="submit"
          aria-label="Đăng xuất"
          title="Đăng xuất"
          className="flex size-11 items-center justify-center rounded-md text-sidebar-muted transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-white/70"
        >
          <LogOut className="size-[18px]" aria-hidden="true" />
        </button>
      </form>
    </div>
  );
}

export function UserCardSkeleton() {
  return <Skeleton className="h-[68px] bg-sidebar-hover/70" />;
}

/** Avatar + đăng xuất trên top bar mobile. */
export async function TopbarUser() {
  const user = await getSessionUser();
  return (
    <div className="flex items-center gap-1">
      <div className="flex items-center gap-2 pr-1">
        <span
          aria-hidden="true"
          className="flex size-8 items-center justify-center rounded-full bg-primary-soft font-serif text-sm font-semibold text-primary"
        >
          {initials(user.fullName)}
        </span>
        <span className="sr-only">{user.fullName}</span>
        {user.roles[0] ? (
          <Badge variant="indigo" className="hidden sm:inline-flex">
            {user.roles[0].name}
          </Badge>
        ) : null}
      </div>
      <form action={signOut}>
        <button
          type="submit"
          aria-label="Đăng xuất"
          className="flex size-11 items-center justify-center rounded-md text-ink-muted transition-colors hover:bg-surface hover:text-ink"
        >
          <LogOut className="size-5" aria-hidden="true" />
        </button>
      </form>
    </div>
  );
}

export function TopbarUserSkeleton() {
  return <Skeleton className="size-8 rounded-full" />;
}

/** Bottom nav: 4 mục ưu tiên cao nhất mà người dùng có quyền, phần còn lại vào "Thêm". */
export async function MobileNavLoader() {
  const user = await getSessionUser();
  const items = permittedItems(user);
  const ranked = [...items].sort((a, b) => (a.mobilePriority ?? 99) - (b.mobilePriority ?? 99));
  const primary = ranked.slice(0, 4);
  const primaryHrefs = new Set(primary.map((i) => i.href));
  // Giữ thứ tự gốc của menu cho phần hiển thị.
  const main = items.filter((i) => primaryHrefs.has(i.href)).map(toEntry);
  const more = items.filter((i) => !primaryHrefs.has(i.href)).map(toEntry);
  return <MobileNav main={main} more={more} userName={user.fullName} />;
}

export function MobileNavSkeleton() {
  return (
    <div className="flex h-full items-center justify-around px-4" aria-hidden="true">
      {Array.from({ length: 5 }).map((_, i) => (
        <Skeleton key={i} className="h-9 w-12" />
      ))}
    </div>
  );
}
