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

  // Không truyền className: form xếp dọc, các ô cách nhau đều. `space-y` phải đặt ở div bọc, vì đó mới là cha
  // trực tiếp của các ô (đặt trên <form> thì chỉ cách mỗi div bọc, các ô dính sát nhau).
  // Có className (grid / inline): div bọc là `contents` để các ô tham gia thẳng vào bố cục của form.
  const stacked = !className;
  return (
    <form action={formAction} className={className}>
      <div key={version} className={stacked ? "space-y-4" : "contents"}>
        {children}
      </div>
      {state ? (
        <FormMessage
          result={state}
          successFallback={successFallback}
          className={cn("sm:col-span-full", stacked && "mt-4", messageClassName)}
        />
      ) : null}
    </form>
  );
}
