"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useT } from "@/i18n/client";
import type { ActionResult } from "@/lib/action-result";

/**
 * Gửi form tới Server Action mà KHÔNG để React reset các ô đã nhập khi lỗi
 * (form action mặc định reset form). Trả `result`, `pending`, `onSubmit`.
 */
export function useServerForm<T>(
  action: (fd: FormData) => Promise<ActionResult<T>>,
  onSuccess?: (data: T) => void,
) {
  const t = useT();
  const [pending, start] = useTransition();
  const [result, setResult] = useState<ActionResult<T> | null>(null);

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    start(async () => {
      let r: ActionResult<T>;
      try {
        r = await action(fd);
      } catch {
        r = { ok: false, error: t("ui.networkError") };
      }
      setResult(r);
      if (r.ok) onSuccess?.(r.data);
    });
  }

  return { pending, result, onSubmit, clear: () => setResult(null) };
}

export function fieldError(result: ActionResult<unknown> | null, key: string): string | undefined {
  return result && !result.ok ? result.fieldErrors?.[key] : undefined;
}
