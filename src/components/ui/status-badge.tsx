import type { HTMLAttributes } from "react";
import { Badge } from "./badge";

export type StatusTone = "neutral" | "ai" | "shu" | "matcha" | "yamabuki";

const VARIANT = { neutral: "neutral", ai: "indigo", shu: "shu", matcha: "matcha", yamabuki: "yamabuki" } as const;

/** Huy hiệu trạng thái; ánh xạ trạng thái -> tone nằm ở src/lib/order-status.ts. */
export function StatusBadge({
  tone = "neutral",
  label,
  ...props
}: Omit<HTMLAttributes<HTMLSpanElement>, "children"> & { tone?: StatusTone; label: string }) {
  return (
    <Badge variant={VARIANT[tone]} {...props}>
      <span aria-hidden="true" className="size-1.5 rounded-full bg-current opacity-70" />
      {label}
    </Badge>
  );
}
