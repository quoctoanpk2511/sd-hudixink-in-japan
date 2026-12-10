"use client";

import { CalendarClock } from "lucide-react";
import { useState } from "react";
import { useT } from "@/i18n/client";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { setItemExpiryAction } from "../actions";
import { ActionDialog } from "./action-dialog";
import { fieldError } from "./use-server-form";

/** Ghi / sửa / xoá hạn sử dụng của một mục (để trống = xoá). */
export function ExpiryDialog({ itemId, title, current }: { itemId: string; title: string; current: string | null }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex min-h-11 items-center gap-1.5 text-xs font-medium text-primary underline-offset-4 hover:underline lg:min-h-0"
      >
        <CalendarClock aria-hidden="true" className="size-3.5" />
        {current ? t("orders.expiry.edit") : t("orders.expiry.add")}
      </button>
      <ActionDialog
        open={open}
        onClose={() => setOpen(false)}
        title={t("orders.expiry.title")}
        description={title}
        action={setItemExpiryAction}
        submitLabel={t("common.save")}
        pendingLabel={t("common.saving")}
      >
        {(result) => (
          <>
            <input type="hidden" name="itemId" value={itemId} />
            <Field label={t("orders.expiry.label")} hint={t("orders.expiry.hint")} error={fieldError(result, "expiryDate")}>
              <Input type="date" name="expiryDate" defaultValue={current ?? ""} />
            </Field>
          </>
        )}
      </ActionDialog>
    </>
  );
}
