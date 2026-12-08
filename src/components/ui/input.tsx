import type { InputHTMLAttributes, Ref } from "react";
import { cn } from "@/lib/utils";

export function Input({
  className,
  type = "text",
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { ref?: Ref<HTMLInputElement> }) {
  return (
    <input
      type={type}
      className={cn(
        "h-11 w-full rounded-md border border-line-strong bg-card px-3 text-base text-ink placeholder:text-ink-muted/70 sm:text-sm lg:h-10",
        "transition-colors hover:border-ink-muted/60 focus-visible:border-primary focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary/30",
        "disabled:cursor-not-allowed disabled:bg-surface disabled:opacity-60 aria-invalid:border-shu",
        className,
      )}
      {...props}
    />
  );
}
