import { Check } from "lucide-react";
import type { InputHTMLAttributes, ReactNode, Ref } from "react";
import { cn } from "@/lib/utils";

type CheckboxProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & {
  /** Nhãn hiển thị cạnh ô; nếu không có, hãy truyền aria-label. */
  label?: ReactNode;
  ref?: Ref<HTMLInputElement>;
};

/** Ô chọn có vùng chạm 44px (cả nhãn lẫn ô đều bấm được). */
export function Checkbox({ className, label, id, ...props }: CheckboxProps) {
  return (
    <label
      className={cn(
        "relative inline-flex min-h-11 cursor-pointer items-center gap-2.5 text-sm text-ink has-disabled:cursor-not-allowed has-disabled:opacity-60",
        className,
      )}
    >
      <span className="relative inline-flex size-5 shrink-0 items-center justify-center">
        <input
          id={id}
          type="checkbox"
          className="peer size-5 cursor-[inherit] appearance-none rounded-sm border border-line-strong bg-card transition-colors checked:border-primary checked:bg-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary aria-invalid:border-shu"
          {...props}
        />
        <Check
          aria-hidden="true"
          strokeWidth={3}
          className="pointer-events-none absolute size-3.5 text-primary-fg opacity-0 peer-checked:opacity-100"
        />
      </span>
      {label ? <span>{label}</span> : null}
    </label>
  );
}
