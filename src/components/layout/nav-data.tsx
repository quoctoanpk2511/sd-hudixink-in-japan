import { can, type CurrentUser } from "@/lib/auth";
import { getSessionUser } from "./session";
import { NAV_GROUPS, type NavItem } from "@/lib/nav";
import { I18nProvider } from "@/i18n/client";
import { getLocale, getT } from "@/i18n/server";
import type { Messages } from "@/i18n/messages";
import type { Translator } from "@/i18n/translate";
import { KeyRound, LogOut } from "lucide-react";
import Link from "next/link";
import { signOut } from "@/app/(auth)/login/actions";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { SidebarNav } from "./sidebar-nav";
import { MobileNav } from "./mobile-nav";
import type { NavEntry } from "./nav-icons";

function toEntry(item: NavItem, t: Translator<Messages>): NavEntry {
  return {
    href: item.href,
    label: t(`nav.${item.labelKey}`),
    labelJa: item.labelJa,
    icon: item.icon,
  };
}

/** Tên vai trò hệ thống theo ngôn ngữ; vai trò tự tạo giữ tên gốc. */
function roleName(role: { code: string; name: string }, t: Translator<Messages>): string {
  return role.code === "super_admin" || role.code === "admin_jp" || role.code === "admin_vn"
    ? t(`role.${role.code}`)
    : role.name;
}

function permittedItems(user: CurrentUser) {
  return NAV_GROUPS.flatMap((g) => g.items).filter((item) => can(user, item.permission));
}

/** Menu desktop đã lọc theo quyền. Đọc session nên phải nằm trong <Suspense>. */
export async function SidebarNavLoader() {
  const [user, t, locale] = await Promise.all([getSessionUser(), getT(), getLocale()]);
  const groups = NAV_GROUPS.map((g) => ({
    label: t(`nav.${g.labelKey}`),
    items: g.items.filter((item) => can(user, item.permission)).map((i) => toEntry(i, t)),
  })).filter((g) => g.items.length > 0);
  return (
    <I18nProvider locale={locale}>
      <SidebarNav groups={groups} />
    </I18nProvider>
  );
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
  const [user, t, locale] = await Promise.all([getSessionUser(), getT(), getLocale()]);
  return (
    <I18nProvider locale={locale}>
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
            {user.roles.length ? user.roles.map((r) => roleName(r, t)).join(", ") : user.email}
          </p>
        </div>
        <Link
          href="/account/password"
          aria-label={t("nav.changePassword")}
          title={t("nav.changePassword")}
          className="-mr-2 flex size-11 items-center justify-center rounded-md text-sidebar-muted transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-white/70"
        >
          <KeyRound className="size-[18px]" aria-hidden="true" />
        </Link>
        <form action={signOut}>
          <button
            type="submit"
            aria-label={t("nav.signOut")}
            title={t("nav.signOut")}
            className="flex size-11 items-center justify-center rounded-md text-sidebar-muted transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-white/70"
          >
            <LogOut className="size-[18px]" aria-hidden="true" />
          </button>
        </form>
      </div>
    </I18nProvider>
  );
}

export function UserCardSkeleton() {
  return <Skeleton className="h-[68px] bg-sidebar-hover/70" />;
}

/** Avatar + đăng xuất trên top bar mobile. */
export async function TopbarUser() {
  const [user, t, locale] = await Promise.all([getSessionUser(), getT(), getLocale()]);
  return (
    <I18nProvider locale={locale}>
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
              {roleName(user.roles[0], t)}
            </Badge>
          ) : null}
        </div>
        <Link
          href="/account/password"
          aria-label={t("nav.changePassword")}
          className="flex size-11 items-center justify-center rounded-md text-ink-muted transition-colors hover:bg-surface hover:text-ink"
        >
          <KeyRound className="size-5" aria-hidden="true" />
        </Link>
        <form action={signOut}>
          <button
            type="submit"
            aria-label={t("nav.signOut")}
            className="flex size-11 items-center justify-center rounded-md text-ink-muted transition-colors hover:bg-surface hover:text-ink"
          >
            <LogOut className="size-5" aria-hidden="true" />
          </button>
        </form>
      </div>
    </I18nProvider>
  );
}

export function TopbarUserSkeleton() {
  return <Skeleton className="size-8 rounded-full" />;
}

/** Bottom nav: 4 mục ưu tiên cao nhất mà người dùng có quyền, phần còn lại vào "Thêm". */
export async function MobileNavLoader() {
  const [user, t, locale] = await Promise.all([getSessionUser(), getT(), getLocale()]);
  const items = permittedItems(user);
  const ranked = [...items].sort((a, b) => (a.mobilePriority ?? 99) - (b.mobilePriority ?? 99));
  const primary = ranked.slice(0, 4);
  const primaryHrefs = new Set(primary.map((i) => i.href));
  // Giữ thứ tự gốc của menu cho phần hiển thị.
  const main = items.filter((i) => primaryHrefs.has(i.href)).map((i) => toEntry(i, t));
  const more = items.filter((i) => !primaryHrefs.has(i.href)).map((i) => toEntry(i, t));
  return (
    <I18nProvider locale={locale}>
      <MobileNav main={main} more={more} userName={user.fullName} />
    </I18nProvider>
  );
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
