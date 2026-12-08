"use client";

import { useActionState, useEffect, useState } from "react";
import { Ban } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";
import { Textarea } from "@/components/ui/textarea";
import { formatVND } from "@/lib/format";
import { cancelPaymentAction } from "../actions";

export function CancelPaymentButton({
  paymentId,
  summary,
  amountVnd,
}: {
  paymentId: string;
  summary: string;
  amountVnd: number;
}) {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState(cancelPaymentAction, null);

  useEffect(() => {
    if (state?.ok) {
      const t = setTimeout(() => setOpen(false), 600);
      return () => clearTimeout(t);
    }
  }, [state]);

  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => setOpen(true)}
        aria-label={`Huỷ khoản thanh toán ${summary}`}
        className="text-shu-ink"
      >
        <Ban aria-hidden="true" className="size-4" />
        Huỷ
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Huỷ khoản thanh toán"
        description={`${summary} · ${formatVND(amountVnd)}. Khoản này sẽ chuyển sang trạng thái Đã huỷ và không còn tính vào công nợ.`}
      >
        <form action={action} className="space-y-4">
          <input type="hidden" name="paymentId" value={paymentId} />
          <Field label="Lý do huỷ" required error={state && !state.ok ? state.fieldErrors?.reason : undefined}>
            <Textarea name="reason" rows={3} maxLength={500} />
          </Field>
          <FormMessage result={state} />
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="outline" onClick={() => setOpen(false)}>
              Đóng
            </Button>
            <SubmitButton variant="danger" pendingLabel="Đang huỷ…" disabled={state?.ok === true}>
              Xác nhận huỷ
            </SubmitButton>
          </div>
        </form>
      </Dialog>
    </>
  );
}
