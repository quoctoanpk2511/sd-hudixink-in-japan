"use client";

import { useState, type InputHTMLAttributes, type Ref } from "react";
import { cn } from "@/lib/utils";
import { digitsOnly, formatMoneyDigits } from "./money-format";

type MoneyInputProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "type" | "value" | "defaultValue" | "onChange" | "name"
> & {
  /** Tên field gửi theo form; giá trị gửi là số nguyên thuần (vd. "1250000"), rỗng nếu chưa nhập. */
  name: string;
  defaultValue?: number | null;
  /** Gọi mỗi lần đổi, null khi rỗng. */
  onValueChange?: (value: number | null) => void;
  /** Hậu tố hiển thị, mặc định "₫". */
  suffix?: string;
  ref?: Ref<HTMLInputElement>;
};

export function MoneyInput({
  name,
  defaultValue,
  onValueChange,
  suffix = "₫",
  className,
  ...props
}: MoneyInputProps) {
  const [digits, setDigits] = useState(defaultValue == null ? "" : digitsOnly(String(Math.round(defaultValue))));

  return (
    <div className="relative w-full">
      <input
        type="text"
        inputMode="numeric"
        autoComplete="off"
        value={formatMoneyDigits(digits)}
        onChange={(e) => {
          const d = digitsOnly(e.target.value);
          setDigits(d);
          onValueChange?.(d === "" ? null : Number(d));
        }}
        className={cn(
          "h-11 w-full rounded-md border border-line-strong bg-card pr-9 pl-3 text-right text-base text-ink tabular-nums placeholder:text-ink-muted/70 sm:text-sm lg:h-10",
          "transition-colors hover:border-ink-muted/60 focus-visible:border-primary focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary/30",
          "disabled:cursor-not-allowed disabled:bg-surface disabled:opacity-60 aria-invalid:border-shu",
          className,
        )}
        {...props}
      />
      <span aria-hidden="true" className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-ink-muted">
        {suffix}
      </span>
      <input type="hidden" name={name} value={digits} disabled={props.disabled} />
    </div>
  );
}
