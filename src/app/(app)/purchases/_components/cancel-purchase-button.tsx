"use client";

import { useActionState, useState } from "react";
import { Ban } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { Textarea } from "@/components/ui/textarea";
import { useT } from "@/i18n/client";
import { cancelPurchaseAction } from "../actions";

export function CancelPurchaseButton({ purchaseId, poNumber }: { purchaseId: string; poNumber: string }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState(cancelPurchaseAction, null);
  const done = state?.ok === true;

  const reasonError = state && !state.ok ? state.fieldErrors?.reason : undefined;

  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)} className="text-shu-ink">
        <Ban aria-hidden="true" /> {t("purchases.cancel.button")}
      </Button>
      <Dialog
        open={open && !done}
        onClose={() => setOpen(false)}
        title={t("purchases.cancel.title", { po: poNumber })}
        description={t("purchases.cancel.description")}
      >
        <form id="cancel-purchase-form" action={action} className="space-y-4">
          <input type="hidden" name="purchaseId" value={purchaseId} />
          {state && !state.ok && !reasonError ? <Alert variant="error">{state.error}</Alert> : null}
          <Field label={t("purchases.cancel.reason")} required error={reasonError}>
            <Textarea name="reason" rows={3} placeholder={t("purchases.cancel.reasonPlaceholder")} />
          </Field>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="outline" onClick={() => setOpen(false)}>
              {t("purchases.cancel.keep")}
            </Button>
            <SubmitButton variant="danger" pendingLabel={t("purchases.cancel.cancelling")}>
              {t("purchases.cancel.confirm")}
            </SubmitButton>
          </div>
        </form>
      </Dialog>
    </>
  );
}
