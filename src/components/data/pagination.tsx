"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useT } from "@/i18n/client";
import { cn } from "@/lib/utils";
import { clampPage, pageCount, pageRange, pageWindow } from "./pagination-utils";
import { buildHref, type QueryParams } from "./query-string";

/** Phân trang bằng link `?page=`; `params` = query hiện có (để giữ q, tab, filter…). */
export function Pagination({
  page,
  pageSize,
  total,
  basePath,
  params = {},
  className,
}: {
  page: number;
  pageSize: number;
  total: number;
  basePath: string;
  params?: QueryParams;
  className?: string;
}) {
  const t = useT();
  const pages = pageCount(total, pageSize);
  const current = clampPage(page, pages);
  const { from, to } = pageRange(current, pageSize, total);
  const href = (p: number) => buildHref(basePath, params, { page: p <= 1 ? undefined : String(p) });
  const base =
    "inline-flex size-11 items-center justify-center rounded-md text-sm tabular-nums transition-colors lg:size-9";

  return (
    <nav aria-label={t("ui.pagination")} className={cn("flex flex-col items-center gap-3 sm:flex-row sm:justify-between", className)}>
      <p className="text-sm text-ink-muted tabular-nums" aria-live="polite">
        {total === 0 ? t("ui.noRecords") : t("ui.recordRange", { from, to, total })}
      </p>
      {pages > 1 ? (
        <ul className="flex items-center gap-1">
          <li>
            {current > 1 ? (
              <Link href={href(current - 1)} aria-label={t("ui.prevPage")} className={cn(base, "border border-line-strong bg-card hover:bg-surface")}>
                <ChevronLeft aria-hidden="true" className="size-4" />
              </Link>
            ) : (
              <span aria-hidden="true" className={cn(base, "border border-line text-ink-muted/40")}>
                <ChevronLeft className="size-4" />
              </span>
            )}
          </li>
          {pageWindow(current, pages).map((item, i) =>
            item === "gap" ? (
              <li key={`gap-${i}`} aria-hidden="true" className="px-1 text-ink-muted">
                …
              </li>
            ) : (
              <li key={item} className="max-sm:not-first:not-last:[&:not(:has([aria-current]))]:hidden">
                <Link
                  href={href(item)}
                  aria-label={t("ui.pageN", { n: item })}
                  aria-current={item === current ? "page" : undefined}
                  className={cn(
                    base,
                    item === current
                      ? "bg-primary font-semibold text-primary-fg"
                      : "text-ink hover:bg-surface",
                  )}
                >
                  {item}
                </Link>
              </li>
            ),
          )}
          <li>
            {current < pages ? (
              <Link href={href(current + 1)} aria-label={t("ui.nextPage")} className={cn(base, "border border-line-strong bg-card hover:bg-surface")}>
                <ChevronRight aria-hidden="true" className="size-4" />
              </Link>
            ) : (
              <span aria-hidden="true" className={cn(base, "border border-line text-ink-muted/40")}>
                <ChevronRight className="size-4" />
              </span>
            )}
          </li>
        </ul>
      ) : null}
    </nav>
  );
}
