"use client";

import { useActionState } from "react";
import { BulkActionBar } from "@/components/data/bulk-action-bar";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/form-message";
import { useT } from "@/i18n/client";
import { bulkItemsAction } from "../actions";

export const ITEMS_FORM_ID = "batch-items-form";

/**
 * Thanh thao tác hàng loạt cho tab Hàng. Checkbox dòng nằm ngoài form (thuộc tính `form`),
 * các nút gửi `intent` = remove | PACKED | SHIPPED | ARRIVED_VN | DELIVERED.
 */
export function ItemsBulkControls({
  batchId,
  canWrite,
  canJp,
  canVn,
}: {
  batchId: string;
  canWrite: boolean;
  canJp: boolean;
  canVn: boolean;
}) {
  const t = useT();
  const [state, formAction, pending] = useActionState(bulkItemsAction, null);
  const btn = (intent: string, label: string, variant: "outline" | "danger" = "outline") => (
    <Button
      key={intent}
      type="submit"
      form={ITEMS_FORM_ID}
      name="intent"
      value={intent}
      variant={variant}
      size="sm"
      disabled={pending}
    >
      {label}
    </Button>
  );
  return (
    <>
      <form id={ITEMS_FORM_ID} action={formAction}>
        <input type="hidden" name="batchId" value={batchId} />
      </form>
      {state ? <FormMessage result={state} className="mb-3" /> : null}
      <BulkActionBar name="ids" formId={ITEMS_FORM_ID}>
        {canJp ? btn("PACKED", t("itemStatus.PACKED")) : null}
        {canJp ? btn("SHIPPED", t("itemStatus.SHIPPED")) : null}
        {canVn ? btn("ARRIVED_VN", t("itemStatus.ARRIVED_VN")) : null}
        {canVn ? btn("DELIVERED", t("itemStatus.DELIVERED")) : null}
        {canWrite ? btn("remove", t("batches.items.remove"), "danger") : null}
      </BulkActionBar>
    </>
  );
}
