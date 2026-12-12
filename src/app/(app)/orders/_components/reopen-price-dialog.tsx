"use client";

import { RotateCcw } from "lucide-react";
import { useState } from "react";
import { useT } from "@/i18n/client";
import { Alert } from "@/components/ui/alert";
import { reopenPriceAction } from "../actions";
import { ActionDialog } from "./action-dialog";

/** Mở lại giá khách đã đồng ý để báo giá lại. */
export function ReopenPriceDialog({ itemId, orderId, title }: { itemId: string; orderId: string; title: string }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex min-h-11 items-center gap-1 text-xs font-medium text-primary underline-offset-4 hover:underline lg:min-h-0"
      >
        <RotateCcw aria-hidden="true" className="size-3.5" />
        {t("orders.reopen.button")}
      </button>
      <ActionDialog
        open={open}
        onClose={() => setOpen(false)}
        title={t("orders.reopen.title")}
        description={title}
        action={reopenPriceAction}
        submitLabel={t("orders.reopen.submit")}
        pendingLabel={t("common.saving")}
      >
        {() => (
          <>
            <input type="hidden" name="itemId" value={itemId} />
            <input type="hidden" name="orderId" value={orderId} />
            <Alert variant="warning">{t("orders.reopen.warning")}</Alert>
          </>
        )}
      </ActionDialog>
    </>
  );
}
