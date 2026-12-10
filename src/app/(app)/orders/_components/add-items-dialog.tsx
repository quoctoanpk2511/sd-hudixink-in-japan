"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { useT } from "@/i18n/client";
import { Button } from "@/components/ui/button";
import { addItemsAction } from "../actions";
import { ActionDialog } from "./action-dialog";
import { OrderItemsEditor } from "./items-editor";

export function AddItemsDialog({ orderId }: { orderId: string }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Plus aria-hidden="true" />
        {t("orders.dialog.addItem")}
      </Button>
      <ActionDialog
        open={open}
        onClose={() => setOpen(false)}
        title={t("orders.dialog.addTitle")}
        description={t("orders.dialog.addDescription")}
        action={addItemsAction}
        submitLabel={t("orders.dialog.addSubmit")}
        pendingLabel={t("orders.dialog.adding")}
      >
        {() => (
          <>
            <input type="hidden" name="orderId" value={orderId} />
            <OrderItemsEditor />
          </>
        )}
      </ActionDialog>
    </>
  );
}
