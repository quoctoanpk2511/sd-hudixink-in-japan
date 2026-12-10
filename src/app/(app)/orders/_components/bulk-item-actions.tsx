"use client";

import { ArrowRightLeft, PackagePlus } from "lucide-react";
import { useState } from "react";
import { useT } from "@/i18n/client";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { assignBatchAction, setItemsStatusAction } from "../actions";
import { NOTE_REQUIRED_STATUSES, commonNextStatuses } from "../_lib/order-logic";
import type { BatchOption } from "../_lib/types";
import { ActionDialog } from "./action-dialog";
import { fieldError } from "./use-server-form";

export const BULK_NAME = "ids";

function checkedIds(formId: string): string[] {
  return [...document.querySelectorAll<HTMLInputElement>(`input[type="checkbox"][name="${BULK_NAME}"][form="${formId}"]:checked`)].map(
    (el) => el.value,
  );
}

function clearSelection(formId: string) {
  document
    .querySelectorAll<HTMLInputElement>(`input[type="checkbox"][name="${BULK_NAME}"][form="${formId}"], input[data-select-all="${BULK_NAME}"]`)
    .forEach((el) => {
      el.checked = false;
      el.indeterminate = false;
    });
  document.dispatchEvent(new Event("change"));
}

/**
 * Hai nút trong BulkActionBar: đổi trạng thái hàng loạt và gán/gỡ đợt.
 * Id dòng lấy từ các checkbox đang chọn (form={formId}) lúc mở hộp thoại.
 */
export function BulkItemActions({
  formId,
  items,
  permissions,
  batches,
}: {
  formId: string;
  items: { id: string; status: string }[];
  permissions: string[];
  batches: BatchOption[];
}) {
  const t = useT();
  const [mode, setMode] = useState<"status" | "batch" | null>(null);
  const [ids, setIds] = useState<string[]>([]);
  const [target, setTarget] = useState("");

  const statusById = new Map(items.map((i) => [i.id, i.status]));
  const targets = commonNextStatuses(ids.map((id) => statusById.get(id) ?? ""), permissions);
  const canBatch = permissions.includes("batch.write");
  const canStatus = permissions.includes("order.update") || permissions.some((p) => p === "status.jp" || p === "status.vn" || p === "order.cancel");

  function open(m: "status" | "batch") {
    setIds(checkedIds(formId));
    setTarget("");
    setMode(m);
  }
  const close = () => setMode(null);
  const done = () => clearSelection(formId);

  const hiddenIds = ids.map((id) => <input key={id} type="hidden" name={BULK_NAME} value={id} />);
  const effectiveTarget = target || targets[0] || "";
  const needNote = NOTE_REQUIRED_STATUSES.includes(effectiveTarget);

  return (
    <>
      {canStatus ? (
        <Button onClick={() => open("status")}>
          <ArrowRightLeft aria-hidden="true" />
          {t("orders.bulk.changeStatus")}
        </Button>
      ) : null}
      {canBatch ? (
        <Button variant="outline" onClick={() => open("batch")}>
          <PackagePlus aria-hidden="true" />
          {t("orders.bulk.assignBatch")}
        </Button>
      ) : null}

      <ActionDialog
        open={mode === "status"}
        onClose={close}
        title={t("orders.bulk.statusTitle")}
        description={t("orders.bulk.selectedCount", { n: ids.length })}
        action={setItemsStatusAction}
        onSuccess={done}
        submitLabel={t("orders.bulk.apply")}
        pendingLabel={t("orders.bulk.applying")}
        danger={needNote}
      >
        {(result) => (
          <>
            {hiddenIds}
            {targets.length === 0 ? (
              <Alert variant="warning">
                {t("orders.bulk.noCommonTarget")}
              </Alert>
            ) : (
              <>
                <Field label={t("orders.bulk.moveTo")} required error={fieldError(result, "status")}>
                  <Select name="status" value={effectiveTarget} onChange={(e) => setTarget(e.target.value)}>
                    {targets.map((s) => (
                      <option key={s} value={s}>
                        {t(`itemStatus.${s}`)}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field
                  label={needNote ? t("orders.bulk.reason") : t("common.note")}
                  required={needNote}
                  hint={needNote ? t("orders.bulk.reasonHint") : undefined}
                  error={fieldError(result, "note")}
                >
                  <Textarea name="note" rows={2} />
                </Field>
              </>
            )}
          </>
        )}
      </ActionDialog>

      <ActionDialog
        open={mode === "batch"}
        onClose={close}
        title={t("orders.bulk.batchTitle")}
        description={t("orders.bulk.batchDescription", { n: ids.length })}
        action={assignBatchAction}
        onSuccess={done}
        submitLabel={t("orders.bulk.apply")}
        pendingLabel={t("orders.bulk.saving")}
      >
        {(result) => (
          <>
            {hiddenIds}
            <Field label={t("orders.bulk.batch")} error={fieldError(result, "batchId")}>
              <Select name="batchId" defaultValue={batches[0]?.id ?? ""}>
                <option value="">{t("orders.bulk.unassign")}</option>
                {batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code}
                    {b.name ? ` · ${b.name}` : ""}
                  </option>
                ))}
              </Select>
            </Field>
          </>
        )}
      </ActionDialog>
    </>
  );
}
