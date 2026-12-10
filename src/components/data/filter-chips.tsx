"use client";

import Link from "next/link";
import { useT } from "@/i18n/client";
import { cn } from "@/lib/utils";
import { buildHref, type QueryParams } from "./query-string";

export type ChipOption = { value: string; label: string; count?: number };

/**
 * Lọc nhanh bằng link `?<paramName>=`. Chip đang chọn bấm lần nữa để bỏ lọc;
 * `allLabel` (nếu có) thêm chip "Tất cả" = bỏ lọc. Tự reset `page`.
 */
export function FilterChips({
  options,
  active,
  basePath,
  params = {},
  paramName = "status",
  allLabel,
  label,
  className,
}: {
  options: ChipOption[];
  active?: string | null;
  basePath: string;
  params?: QueryParams;
  paramName?: string;
  allLabel?: string | null;
  label?: string;
  className?: string;
}) {
  const t = useT();
  const hrefFor = (value?: string) => buildHref(basePath, params, { [paramName]: value, page: undefined });
  const chip = (selected: boolean) =>
    cn(
      "inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3.5 text-sm whitespace-nowrap transition-colors lg:min-h-9",
      selected
        ? "border-primary bg-primary text-primary-fg"
        : "border-line-strong bg-card text-ink hover:bg-surface",
    );

  return (
    <nav aria-label={label ?? t("ui.filters")} className={cn("-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0", className)}>
      <ul className="flex min-w-max gap-2 sm:min-w-0 sm:flex-wrap">
        {allLabel !== null ? (
          <li>
            <Link href={hrefFor(undefined)} scroll={false} aria-current={!active ? "true" : undefined} className={chip(!active)}>
              {allLabel ?? t("common.all")}
            </Link>
          </li>
        ) : null}
        {options.map((o) => {
          const selected = o.value === active;
          return (
            <li key={o.value}>
              <Link
                href={hrefFor(selected ? undefined : o.value)}
                scroll={false}
                aria-current={selected ? "true" : undefined}
                className={chip(selected)}
              >
                {o.label}
                {o.count != null ? <span className={cn("text-xs tabular-nums", selected ? "opacity-80" : "text-ink-muted")}>{o.count}</span> : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
