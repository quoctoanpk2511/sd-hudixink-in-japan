"use client";

import { Loader2 } from "lucide-react";
import { useState, useTransition, type ReactNode } from "react";
import { Button, type ButtonProps } from "@/components/ui/button";
import type { ActionResult } from "@/lib/action-result";

/**
 * Nút chạy Server Action không cần form (xoá bí danh, xoá địa chỉ…), có hộp xác nhận
 * và hiện lỗi ngay bên cạnh.
 */
export function ConfirmActionButton({
  action,
  fields,
  confirm,
  children,
  label,
  variant = "ghost",
  size = "sm",
  className,
}: {
  action: (fd: FormData) => Promise<ActionResult<unknown>>;
  fields: Record<string, string>;
  confirm?: string;
  children: ReactNode;
  /** aria-label đầy đủ cho nút (đặc biệt khi chỉ có icon). */
  label: string;
  variant?: ButtonProps["variant"];
  size?: ButtonProps["size"];
  className?: string;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <span className="inline-flex flex-col items-start">
      <Button
        type="button"
        variant={variant}
        size={size}
        className={className}
        aria-label={label}
        disabled={pending}
        onClick={() => {
          if (confirm && !window.confirm(confirm)) return;
          setError(null);
          const fd = new FormData();
          for (const [k, v] of Object.entries(fields)) fd.set(k, v);
          start(async () => {
            const res = await action(fd);
            if (!res.ok) setError(res.error);
          });
        }}
      >
        {pending ? <Loader2 aria-hidden="true" className="animate-spin" /> : null}
        {children}
      </Button>
      {error ? (
        <span role="alert" className="mt-1 text-xs font-medium text-shu-ink">
          {error}
        </span>
      ) : null}
    </span>
  );
}
