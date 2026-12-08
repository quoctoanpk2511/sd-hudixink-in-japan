"use client";

import { useActionState, useState, type ReactNode } from "react";
import type { ActionResult } from "@/lib/action-result";
import { FormMessage } from "@/components/ui/form-message";
import { cn } from "@/lib/utils";

type State = ActionResult<unknown> | null;
type Action = (prev: State, formData: FormData) => Promise<State>;

/**
 * Form gắn Server Action trả ActionResult: hiện thông báo thành công / lỗi dưới form.
 * `resetOnSuccess`: gắn lại các ô nhập (kể cả MoneyInput) sau khi lưu thành công.
 */
export function ActionForm({
  action,
  children,
  className,
  resetOnSuccess = false,
  successFallback,
  messageClassName,
}: {
  action: Action;
  children: ReactNode;
  className?: string;
  resetOnSuccess?: boolean;
  successFallback?: string;
  messageClassName?: string;
}) {
  const [version, setVersion] = useState(0);
  const [state, formAction] = useActionState<State, FormData>(async (prev, fd) => {
    const result = await action(prev, fd);
    if (result?.ok && resetOnSuccess) setVersion((v) => v + 1);
    return result;
  }, null);

  return (
    <form action={formAction} className={cn("space-y-3", className)}>
      <div key={version} className="contents">
        {children}
      </div>
      {state ? (
        <FormMessage result={state} successFallback={successFallback} className={cn("sm:col-span-full", messageClassName)} />
      ) : null}
    </form>
  );
}
