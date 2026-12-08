import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export { Table, TBody, TCell, THead, THeadCell, TRow } from "@/components/ui/table";

/** Dòng tổng cuối bảng (gói <tr> có viền trên). */
export function TFootRow({ className, ...props }: HTMLAttributes<HTMLTableRowElement>) {
  return <tr className={cn("border-t border-line-strong bg-surface/60", className)} {...props} />;
}
