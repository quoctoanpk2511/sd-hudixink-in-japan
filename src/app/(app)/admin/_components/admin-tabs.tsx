import Link from "next/link";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/admin/users", key: "users", label: "Người dùng" },
  { href: "/admin/roles", key: "roles", label: "Vai trò & quyền" },
] as const;

/** Tab chuyển giữa hai trang quản trị (link thật, server component). */
export function AdminTabs({ active }: { active: "users" | "roles" }) {
  return (
    <nav aria-label="Quản trị" className="mb-6 -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      <ul className="flex min-w-max gap-1 border-b border-line">
        {TABS.map((t) => (
          <li key={t.key}>
            <Link
              href={t.href}
              aria-current={t.key === active ? "page" : undefined}
              className={cn(
                "-mb-px inline-flex min-h-11 items-center border-b-2 px-4 text-sm font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary",
                t.key === active
                  ? "border-shu text-ink"
                  : "border-transparent text-ink-muted hover:border-line-strong hover:text-ink",
              )}
            >
              {t.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
