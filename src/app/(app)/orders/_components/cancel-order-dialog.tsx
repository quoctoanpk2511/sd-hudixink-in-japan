"use client";

import { Ban } from "lucide-react";
import { useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { cancelOrderAction } from "../actions";
import { ActionDialog } from "./action-dialog";
import { fieldError } from "./use-server-form";

export function CancelOrderDialog({ orderId, soNumber }: { orderId: string; soNumber: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" className="text-shu-ink" onClick={() => setOpen(true)}>
        <Ban aria-hidden="true" />
        Huỷ đơn
      </Button>
      <ActionDialog
        open={open}
        onClose={() => setOpen(false)}
        title={`Huỷ đơn ${soNumber}`}
        action={cancelOrderAction}
        submitLabel="Xác nhận huỷ đơn"
        pendingLabel="Đang huỷ…"
        danger
      >
        {(result) => (
          <>
            <input type="hidden" name="orderId" value={orderId} />
            <Alert variant="warning">
              Mọi dòng chưa gửi đi sẽ chuyển sang &quot;Đã huỷ&quot;. Chứng từ không bị xoá, vẫn xem lại được.
            </Alert>
            <Field label="Lý do huỷ" required error={fieldError(result, "note")}>
              <Textarea name="note" rows={3} placeholder="Ví dụ: khách không lấy nữa" />
            </Field>
          </>
        )}
      </ActionDialog>
    </>
  );
}
