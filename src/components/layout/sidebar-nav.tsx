"use client";

import { usePathname } from "next/navigation";
import { useT } from "@/i18n/client";
import { cn } from "@/lib/utils";
import { NavLink } from "./nav-link";
import { isActivePath, NAV_ICONS, type NavGroupEntry } from "./nav-icons";

export function SidebarNav({ groups }: { groups: NavGroupEntry[] }) {
  const pathname = usePathname();
  const t = useT();
  return (
    <nav aria-label={t("nav.mainNav")} className="flex flex-col gap-6">
      {groups.map((group) => (
        <div key={group.label}>
          <p className="px-3 pb-2 text-[11px] font-semibold tracking-[0.12em] text-sidebar-muted uppercase">
            {group.label}
          </p>
          <ul className="flex flex-col gap-0.5">
            {group.items.map((item) => {
              const active = isActivePath(pathname, item.href);
              const Icon = NAV_ICONS[item.icon];
              return (
                <li key={item.href}>
                  <NavLink
                    href={item.href}
                    spinnerClassName="top-1/2 right-3 -translate-y-1/2"
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "group relative flex min-h-11 items-center gap-3 rounded-md px-3 text-sm transition-colors",
                      "focus-visible:outline-white/70",
                      active
                        ? "bg-sidebar-hover font-medium text-white"
                        : "text-sidebar-ink/85 hover:bg-sidebar-hover/60 hover:text-white",
                    )}
                  >
                    {active ? (
                      <span aria-hidden="true" className="absolute top-2 bottom-2 left-0 w-[3px] rounded-r bg-shu" />
                    ) : null}
                    <Icon className="size-[18px] shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    <span className="flex-1 truncate">{item.label}</span>
                    <span lang="ja" className="font-jp text-xs text-sidebar-muted transition-opacity group-has-[[data-pending=true]]:opacity-0">
                      {item.labelJa}
                    </span>
                  </NavLink>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
