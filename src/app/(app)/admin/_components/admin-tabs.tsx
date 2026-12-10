import Link from "next/link";
import { getT } from "@/i18n/server";
import { cn } from "@/lib/utils";

/** Tab chuyển giữa hai trang quản trị (link thật, server component). */
export async function AdminTabs({ active }: { active: "users" | "roles" | "audit" }) {
  const t = await getT();
  const tabs = [
    { href: "/admin/users", key: "users", label: t("admin.tabUsers") },
    { href: "/admin/roles", key: "roles", label: t("admin.tabRoles") },
    { href: "/admin/audit", key: "audit", label: t("admin.tabAudit") },
  ] as const;
  return (
    <nav aria-label={t("admin.tabsLabel")} className="mb-6 -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      <ul className="flex min-w-max gap-1 border-b border-line">
        {tabs.map((tab) => (
          <li key={tab.key}>
            <Link
              href={tab.href}
              aria-current={tab.key === active ? "page" : undefined}
              className={cn(
                "-mb-px inline-flex min-h-11 items-center border-b-2 px-4 text-sm font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary",
                tab.key === active
                  ? "border-shu text-ink"
                  : "border-transparent text-ink-muted hover:border-line-strong hover:text-ink",
              )}
            >
              {tab.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
