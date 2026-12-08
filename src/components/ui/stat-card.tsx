import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

const TONE = {
  neutral: "before:bg-line-strong",
  ai: "before:bg-primary",
  shu: "before:bg-shu",
  matcha: "before:bg-matcha",
  yamabuki: "before:bg-yamabuki",
} as const;

export type StatTone = keyof typeof TONE;

/** Thẻ KPI: nhãn nhỏ, giá trị lớn (serif), phụ chú; vạch màu mảnh bên trái theo tone. */
export function StatCard({
  label,
  value,
  hint,
  tone = "neutral",
  icon,
  className,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  tone?: StatTone;
  icon?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-lg border border-line bg-card p-4 pl-5 shadow-card",
        "before:absolute before:inset-y-0 before:left-0 before:w-1",
        TONE[tone],
        className,
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-medium tracking-wide text-ink-muted">{label}</p>
        {icon ? (
          <span aria-hidden="true" className="text-ink-muted [&_svg]:size-4">
            {icon}
          </span>
        ) : null}
      </div>
      <p className="mt-1.5 font-serif text-2xl leading-tight font-semibold text-ink tabular-nums">{value}</p>
      {hint ? <p className="mt-1 text-xs text-ink-muted">{hint}</p> : null}
    </div>
  );
}
