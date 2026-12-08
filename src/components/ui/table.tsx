import type { HTMLAttributes, TdHTMLAttributes, ThHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

/** Bảng cuộn ngang trên mobile. Dùng `caption` (sr-only) để mô tả bảng. */
export function Table({
  className,
  caption,
  wrapperClassName,
  children,
  ...props
}: HTMLAttributes<HTMLTableElement> & { caption?: string; wrapperClassName?: string }) {
  return (
    <div
      className={cn("w-full overflow-x-auto rounded-lg border border-line bg-card shadow-card", wrapperClassName)}
      tabIndex={0}
      role="region"
      aria-label={caption}
    >
      <table className={cn("w-full min-w-max border-collapse text-left text-sm", className)} {...props}>
        {caption ? <caption className="sr-only">{caption}</caption> : null}
        {children}
      </table>
    </div>
  );
}

export function THead({ className, ...props }: HTMLAttributes<HTMLTableSectionElement>) {
  return <thead className={cn("border-b border-line-strong bg-surface/60", className)} {...props} />;
}

export function TBody({ className, ...props }: HTMLAttributes<HTMLTableSectionElement>) {
  return <tbody className={cn("divide-y divide-line", className)} {...props} />;
}

export function TRow({
  className,
  selected,
  ...props
}: HTMLAttributes<HTMLTableRowElement> & { selected?: boolean }) {
  return (
    <tr
      data-selected={selected || undefined}
      className={cn("transition-colors hover:bg-surface/50 data-[selected]:bg-primary-soft/60", className)}
      {...props}
    />
  );
}

export function THeadCell({
  className,
  align,
  ...props
}: ThHTMLAttributes<HTMLTableCellElement> & { align?: "left" | "right" | "center" }) {
  return (
    <th
      scope="col"
      className={cn(
        "px-4 py-3 text-xs font-semibold tracking-wide whitespace-nowrap text-ink-muted",
        align === "right" && "text-right",
        align === "center" && "text-center",
        className,
      )}
      {...props}
    />
  );
}

export function TCell({
  className,
  align,
  ...props
}: TdHTMLAttributes<HTMLTableCellElement> & { align?: "left" | "right" | "center" }) {
  return (
    <td
      className={cn(
        "px-4 py-3 align-middle text-ink",
        align === "right" && "text-right tabular-nums",
        align === "center" && "text-center",
        className,
      )}
      {...props}
    />
  );
}
