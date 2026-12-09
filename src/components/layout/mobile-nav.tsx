"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { LogOut, MoreHorizontal, X } from "lucide-react";
import { signOut } from "@/app/(auth)/login/actions";
import { useT } from "@/i18n/client";
import { cn } from "@/lib/utils";
import { LanguageSwitch } from "./language-switch";
import { NavLink } from "./nav-link";
import { isActivePath, NAV_ICONS, type NavEntry } from "./nav-icons";

type MobileNavProps = { main: NavEntry[]; more: NavEntry[]; userName: string };

export function MobileNav({ main, more, userName }: MobileNavProps) {
  const pathname = usePathname();
  const t = useT();
  const [open, setOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const moreActive = more.some((i) => isActivePath(pathname, i.href));

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const itemClass = (active: boolean) =>
    cn(
      "relative flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 px-1 text-[11px] transition-colors",
      active ? "font-semibold text-primary" : "text-ink-muted hover:text-ink",
    );

  return (
    <>
      <nav aria-label={t("nav.quickNav")} className="flex h-full items-stretch">
        {main.map((item) => {
          const active = isActivePath(pathname, item.href);
          const Icon = NAV_ICONS[item.icon];
          return (
            <NavLink key={item.href} href={item.href} spinnerClassName="top-1.5 right-2" aria-current={active ? "page" : undefined} className={itemClass(active)}>
              {active ? <span aria-hidden="true" className="absolute top-0 h-[3px] w-8 rounded-b bg-shu" /> : null}
              <Icon className="size-5" strokeWidth={active ? 2 : 1.6} aria-hidden="true" />
              <span className="max-w-full truncate">{item.label}</span>
            </NavLink>
          );
        })}
        {more.length > 0 ? (
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-haspopup="dialog"
            aria-expanded={open}
            className={itemClass(moreActive)}
          >
            {moreActive ? <span aria-hidden="true" className="absolute top-0 h-[3px] w-8 rounded-b bg-shu" /> : null}
            <MoreHorizontal className="size-5" strokeWidth={1.6} aria-hidden="true" />
            <span>{t("nav.more")}</span>
          </button>
        ) : null}
      </nav>

      <dialog
        ref={dialogRef}
        aria-label={t("nav.allItems")}
        onClose={() => setOpen(false)}
        onClick={(e) => {
          if (e.target === dialogRef.current) setOpen(false);
        }}
        className="animate-sheet-up m-0 mt-auto max-h-[85dvh] w-full max-w-none overflow-y-auto rounded-t-xl border-t border-line bg-card p-0 text-ink shadow-pop backdrop:bg-ink/40 backdrop:animate-fade-in"
      >
        <div className="pb-safe px-4 pt-3 pb-5">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="font-serif text-base font-semibold">{t("nav.allItems")}</h2>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label={t("common.close")}
              className="flex size-11 items-center justify-center rounded-md text-ink-muted hover:bg-surface"
            >
              <X className="size-5" aria-hidden="true" />
            </button>
          </div>
          <ul className="grid grid-cols-1 gap-1">
            {more.map((item) => {
              const active = isActivePath(pathname, item.href);
              const Icon = NAV_ICONS[item.icon];
              return (
                <li key={item.href}>
                  <NavLink
                    href={item.href}
                    spinnerClassName="top-1/2 right-3 -translate-y-1/2"
                    onClick={() => setOpen(false)}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex min-h-12 items-center gap-3 rounded-md px-3 text-sm",
                      active ? "bg-primary-soft font-medium text-primary" : "hover:bg-surface",
                    )}
                  >
                    <Icon className="size-5" strokeWidth={1.6} aria-hidden="true" />
                    <span className="flex-1">{item.label}</span>
                    <span lang="ja" className="font-jp text-xs text-ink-muted">
                      {item.labelJa}
                    </span>
                  </NavLink>
                </li>
              );
            })}
          </ul>
          <div className="mt-3 flex items-center justify-between border-t border-line px-3 pt-3 text-sm">
            <span className="text-ink-muted">{t("language.label")}</span>
            <LanguageSwitch />
          </div>
          <form action={signOut} className="mt-1">
            <button
              type="submit"
              className="flex min-h-12 w-full items-center gap-3 rounded-md px-3 text-sm text-shu-ink hover:bg-shu-soft"
            >
              <LogOut className="size-5" aria-hidden="true" />
              <span className="flex-1 text-left">{t("nav.signOut")}</span>
              <span className="truncate text-xs text-ink-muted">{userName}</span>
            </button>
          </form>
        </div>
      </dialog>
    </>
  );
}
