"use client";

import { Ban } from "lucide-react";
import { useState } from "react";
import { useT } from "@/i18n/client";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { cancelOrderAction } from "../actions";
import { ActionDialog } from "./action-dialog";
import { fieldError } from "./use-server-form";

export function CancelOrderDialog({ orderId, soNumber }: { orderId: string; soNumber: string }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" className="text-shu-ink" onClick={() => setOpen(true)}>
        <Ban aria-hidden="true" />
        {t("orders.dialog.cancelOrder")}
      </Button>
      <ActionDialog
        open={open}
        onClose={() => setOpen(false)}
        title={t("orders.dialog.cancelTitle", { so: soNumber })}
        action={cancelOrderAction}
        submitLabel={t("orders.dialog.cancelSubmit")}
        pendingLabel={t("orders.dialog.cancelling")}
        danger
      >
        {(result) => (
          <>
            <input type="hidden" name="orderId" value={orderId} />
            <Alert variant="warning">
              {t("orders.dialog.cancelWarning")}
            </Alert>
            <Field label={t("orders.dialog.cancelReason")} required error={fieldError(result, "note")}>
              <Textarea name="note" rows={3} placeholder={t("orders.dialog.cancelPlaceholder")} />
            </Field>
          </>
        )}
      </ActionDialog>
    </>
  );
}
