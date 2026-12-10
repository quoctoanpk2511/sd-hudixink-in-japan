"use client";

import { useActionState, useEffect, useState } from "react";
import { Ban } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";
import { Textarea } from "@/components/ui/textarea";
import { useT } from "@/i18n/client";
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
  const t = useT();
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState(cancelPaymentAction, null);

  useEffect(() => {
    if (state?.ok) {
      const timer = setTimeout(() => setOpen(false), 600);
      return () => clearTimeout(timer);
    }
  }, [state]);

  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => setOpen(true)}
        aria-label={t("payments.cancel.ariaLabel", { summary })}
        className="text-shu-ink"
      >
        <Ban aria-hidden="true" className="size-4" />
        {t("common.cancel")}
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={t("payments.cancel.title")}
        description={t("payments.cancel.description", { summary, amount: formatVND(amountVnd) })}
      >
        <form action={action} className="space-y-4">
          <input type="hidden" name="paymentId" value={paymentId} />
          <Field label={t("payments.cancel.reason")} required error={state && !state.ok ? state.fieldErrors?.reason : undefined}>
            <Textarea name="reason" rows={3} maxLength={500} />
          </Field>
          <FormMessage result={state} />
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="outline" onClick={() => setOpen(false)}>
              {t("common.close")}
            </Button>
            <SubmitButton variant="danger" pendingLabel={t("payments.cancel.pending")} disabled={state?.ok === true}>
              {t("payments.cancel.confirm")}
            </SubmitButton>
          </div>
        </form>
      </Dialog>
    </>
  );
}
