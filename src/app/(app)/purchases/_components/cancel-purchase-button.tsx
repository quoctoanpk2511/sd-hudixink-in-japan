"use client";

import { useActionState, useState } from "react";
import { Ban } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { Textarea } from "@/components/ui/textarea";
import { cancelPurchaseAction } from "../actions";

export function CancelPurchaseButton({ purchaseId, poNumber }: { purchaseId: string; poNumber: string }) {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState(cancelPurchaseAction, null);
  const done = state?.ok === true;

  const reasonError = state && !state.ok ? state.fieldErrors?.reason : undefined;

  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)} className="text-shu-ink">
        <Ban aria-hidden="true" /> Huỷ phiếu
      </Button>
      <Dialog
        open={open && !done}
        onClose={() => setOpen(false)}
        title={`Huỷ phiếu ${poNumber}`}
        description="Các dòng đơn đang ở trạng thái Đã mua sẽ quay về Đã chốt. Phiếu không bị xoá, chỉ chuyển sang Đã huỷ."
      >
        <form id="cancel-purchase-form" action={action} className="space-y-4">
          <input type="hidden" name="purchaseId" value={purchaseId} />
          {state && !state.ok && !reasonError ? <Alert variant="error">{state.error}</Alert> : null}
          <Field label="Lý do huỷ" required error={reasonError}>
            <Textarea name="reason" rows={3} placeholder="Ví dụ: nhập nhầm người bán" />
          </Field>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="outline" onClick={() => setOpen(false)}>
              Không huỷ
            </Button>
            <SubmitButton variant="danger" pendingLabel="Đang huỷ…">
              Xác nhận huỷ phiếu
            </SubmitButton>
          </div>
        </form>
      </Dialog>
    </>
  );
}
