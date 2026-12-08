import type { Ref, TextareaHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export function Textarea({
  className,
  rows = 3,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement> & { ref?: Ref<HTMLTextAreaElement> }) {
  return (
    <textarea
      rows={rows}
      className={cn(
        "min-h-24 w-full rounded-md border border-line-strong bg-card px-3 py-2.5 text-base leading-relaxed text-ink placeholder:text-ink-muted/70 sm:text-sm",
        "transition-colors hover:border-ink-muted/60 focus-visible:border-primary focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary/30",
        "disabled:cursor-not-allowed disabled:bg-surface disabled:opacity-60 aria-invalid:border-shu",
        className,
      )}
      {...props}
    />
  );
}
