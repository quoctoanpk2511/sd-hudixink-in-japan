"use client";

import { useId, type ReactNode } from "react";
import { useT } from "@/i18n/client";
import type { ActionResult } from "@/lib/action-result";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { FormMessage } from "@/components/ui/form-message";
import { PendingButton } from "./pending-button";
import { useServerForm } from "./use-server-form";

function FormBody<T>({
  formId,
  action,
  onClose,
  onSuccess,
  submitLabel,
  pendingLabel,
  danger,
  children,
}: {
  formId: string;
  action: (fd: FormData) => Promise<ActionResult<T>>;
  onClose: () => void;
  onSuccess?: (data: T) => void;
  submitLabel: string;
  pendingLabel?: string;
  danger?: boolean;
  children: (result: ActionResult<T> | null) => ReactNode;
}) {
  const t = useT();
  const { pending, result, onSubmit } = useServerForm(action, (d) => {
    onSuccess?.(d);
    onClose();
  });
  return (
    <>
      <form id={formId} onSubmit={onSubmit} className="space-y-4">
        {children(result)}
        <FormMessage result={result} />
      </form>
      {/* Nút nằm ngoài <form> (footer của Dialog) nên gắn bằng thuộc tính form. */}
      <FooterPortal>
        <Button variant="outline" onClick={onClose}>
          {t("common.close")}
        </Button>
        <PendingButton form={formId} pending={pending} pendingLabel={pendingLabel} variant={danger ? "danger" : "primary"}>
          {submitLabel}
        </PendingButton>
      </FooterPortal>
    </>
  );
}

// Dialog nhận `footer` qua prop; để footer nằm cùng trạng thái form, ta dựng footer ngay trong thân.
function FooterPortal({ children }: { children: ReactNode }) {
  return (
    <div className="mt-5 flex flex-col-reverse gap-2 border-t border-line pt-4 sm:flex-row sm:justify-end">{children}</div>
  );
}

/**
 * Hộp thoại chứa một form gửi tới Server Action. Form chỉ được dựng khi mở (mỗi lần mở là state mới).
 * `children` nhận kết quả lần gửi gần nhất để hiện lỗi từng ô.
 */
export function ActionDialog<T>({
  open,
  onClose,
  title,
  description,
  action,
  onSuccess,
  submitLabel,
  pendingLabel,
  danger,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  action: (fd: FormData) => Promise<ActionResult<T>>;
  onSuccess?: (data: T) => void;
  submitLabel: string;
  pendingLabel?: string;
  danger?: boolean;
  children: (result: ActionResult<T> | null) => ReactNode;
}) {
  const formId = useId();
  return (
    <Dialog open={open} onClose={onClose} title={title} description={description}>
      {open ? (
        <FormBody
          formId={formId}
          action={action}
          onClose={onClose}
          onSuccess={onSuccess}
          submitLabel={submitLabel}
          pendingLabel={pendingLabel}
          danger={danger}
        >
          {children}
        </FormBody>
      ) : null}
    </Dialog>
  );
}
