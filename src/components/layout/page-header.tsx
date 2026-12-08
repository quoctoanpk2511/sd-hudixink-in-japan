import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type PageHeaderProps = {
  title: string;
  /** Phụ đề tiếng Nhật, mang tính trang trí. */
  titleJa?: string;
  description?: ReactNode;
  actions?: ReactNode;
  className?: string;
};

export function PageHeader({ title, titleJa, description, actions, className }: PageHeaderProps) {
  return (
    <header className={cn("mb-8", className)}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="flex flex-wrap items-baseline gap-x-3 gap-y-1 font-serif text-2xl font-semibold text-ink sm:text-[1.75rem]">
            {title}
            {titleJa ? (
              <span lang="ja" className="font-jp text-base font-medium text-ink-muted">
                {titleJa}
              </span>
            ) : null}
          </h1>
          {description ? <p className="mt-2 max-w-2xl text-sm text-ink-muted">{description}</p> : null}
        </div>
        {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
      </div>
      <div className="relative mt-5 h-px bg-line" aria-hidden="true">
        <span className="absolute -top-px left-0 h-[3px] w-10 rounded-full bg-shu" />
      </div>
    </header>
  );
}
