import { cva, type VariantProps } from "class-variance-authority";
import type { ButtonHTMLAttributes, Ref } from "react";
import { cn } from "@/lib/utils";

export const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors duration-150 select-none disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary: "bg-primary text-primary-fg shadow-card hover:bg-primary-hover",
        secondary: "bg-primary-soft text-primary hover:bg-[#d9e3ee]",
        outline: "border border-line-strong bg-card text-ink hover:bg-surface",
        ghost: "text-ink hover:bg-surface",
        danger: "bg-shu text-shu-fg shadow-card hover:bg-shu-hover",
      },
      size: {
        sm: "h-11 px-3 lg:h-9",
        md: "h-11 px-4 lg:h-10",
        lg: "h-12 px-6 text-base",
        icon: "size-11 lg:size-10",
      },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof buttonVariants> & { ref?: Ref<HTMLButtonElement> };

export function Button({ className, variant, size, type = "button", ...props }: ButtonProps) {
  return <button type={type} className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}
