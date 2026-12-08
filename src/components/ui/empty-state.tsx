import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Vòng enso (円相) vẽ tay, nét hơi hở. */
function Enso({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" className={className} fill="none">
      <path
        d="M62 14c-22-8-48 4-53 30-5 27 14 47 40 47 24 0 42-18 42-41 0-14-7-25-16-32"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  );
}

type EmptyStateProps = {
  icon: LucideIcon;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
};

export function EmptyState({ icon: Icon, title, description, action, className }: EmptyStateProps) {
  return (
    <div className={cn("flex flex-col items-center px-6 py-12 text-center", className)}>
      <div className="relative mb-5 flex size-24 items-center justify-center">
        <Enso className="absolute inset-0 size-full text-line-strong" />
        <Icon className="size-8 text-primary" strokeWidth={1.5} aria-hidden="true" />
      </div>
      <h2 className="font-serif text-lg font-semibold">{title}</h2>
      {description ? <p className="mt-1.5 max-w-md text-sm text-ink-muted">{description}</p> : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}
