"use client";

import { Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useT } from "@/i18n/client";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { deleteOrderAction } from "../actions";
import { ActionDialog } from "./action-dialog";

/** Xoá hẳn đơn đã huỷ khỏi cơ sở dữ liệu (quyền order.delete). */
export function DeleteOrderDialog({ orderId, soNumber }: { orderId: string; soNumber: string }) {
  const t = useT();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="danger" onClick={() => setOpen(true)}>
        <Trash2 aria-hidden="true" />
        {t("orders.delete.button")}
      </Button>
      <ActionDialog
        open={open}
        onClose={() => setOpen(false)}
        title={t("orders.delete.title", { so: soNumber })}
        action={deleteOrderAction}
        onSuccess={() => router.replace("/orders")}
        submitLabel={t("orders.delete.submit")}
        pendingLabel={t("orders.delete.pending")}
        danger
      >
        {() => (
          <>
            <input type="hidden" name="orderId" value={orderId} />
            <Alert variant="warning">{t("orders.delete.warning")}</Alert>
          </>
        )}
      </ActionDialog>
    </>
  );
}
