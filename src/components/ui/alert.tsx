import { AlertTriangle, CheckCircle2, Info, XCircle } from "lucide-react";
import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

const TONES = {
  info: { box: "border-primary/25 bg-info-soft text-primary", icon: Info, role: "status" },
  success: { box: "border-matcha/30 bg-matcha-soft text-matcha-ink", icon: CheckCircle2, role: "status" },
  warning: { box: "border-yamabuki/40 bg-yamabuki-soft text-yamabuki-ink", icon: AlertTriangle, role: "status" },
  error: { box: "border-shu/30 bg-danger-soft text-shu-ink", icon: XCircle, role: "alert" },
} as const;

export type AlertVariant = keyof typeof TONES;

export function Alert({
  variant = "info",
  title,
  children,
  className,
  ...props
}: Omit<HTMLAttributes<HTMLDivElement>, "title"> & { variant?: AlertVariant; title?: ReactNode }) {
  const t = TONES[variant];
  const Icon = t.icon;
  return (
    <div role={t.role} className={cn("flex gap-3 rounded-md border px-4 py-3 text-sm", t.box, className)} {...props}>
      <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <div className="min-w-0 space-y-0.5">
        {title ? <p className="font-semibold">{title}</p> : null}
        {children ? <div className="leading-relaxed">{children}</div> : null}
      </div>
    </div>
  );
}
