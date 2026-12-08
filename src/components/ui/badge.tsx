import { cva, type VariantProps } from "class-variance-authority";
import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-sm px-2 py-0.5 text-xs font-medium leading-5 whitespace-nowrap",
  {
    variants: {
      variant: {
        neutral: "bg-surface text-ink-muted",
        indigo: "bg-primary-soft text-primary",
        shu: "bg-shu-soft text-shu-ink",
        matcha: "bg-matcha-soft text-matcha-ink",
        yamabuki: "bg-yamabuki-soft text-yamabuki-ink",
      },
    },
    defaultVariants: { variant: "neutral" },
  },
);

export function Badge({
  className,
  variant,
  ...props
}: HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
