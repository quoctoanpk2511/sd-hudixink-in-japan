"use client";

import Link from "next/link";
import { useT } from "@/i18n/client";
import { cn } from "@/lib/utils";
import { buildHref } from "@/components/data/query-string";

export type TabItem = { value: string; label: string; count?: number };

/**
 * Tab dạng link theo `?tab=`. Server Component: nhận `active` đã đọc từ searchParams.
 * `params` là các query hiện có để giữ lại (tự bỏ `page` khi đổi tab).
 */
export function Tabs({
  items,
  active,
  basePath,
  params = {},
  paramName = "tab",
  label,
  className,
}: {
  items: TabItem[];
  active: string;
  basePath: string;
  params?: Record<string, string | undefined>;
  paramName?: string;
  label?: string;
  className?: string;
}) {
  const t = useT();
  return (
    <nav aria-label={label ?? t("ui.tabs")} className={cn("-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0", className)}>
      <ul className="flex min-w-max gap-1 border-b border-line">
        {items.map((tab) => {
          const isActive = tab.value === active;
          return (
            <li key={tab.value}>
              <Link
                href={buildHref(basePath, params, { [paramName]: tab.value, page: undefined })}
                aria-current={isActive ? "page" : undefined}
                scroll={false}
                className={cn(
                  "-mb-px inline-flex min-h-11 items-center gap-2 border-b-2 px-4 text-sm font-medium whitespace-nowrap transition-colors",
                  isActive
                    ? "border-shu text-ink"
                    : "border-transparent text-ink-muted hover:border-line-strong hover:text-ink",
                )}
              >
                {tab.label}
                {tab.count != null ? (
                  <span className="rounded-sm bg-surface px-1.5 text-xs leading-5 text-ink-muted tabular-nums">
                    {tab.count}
                  </span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
