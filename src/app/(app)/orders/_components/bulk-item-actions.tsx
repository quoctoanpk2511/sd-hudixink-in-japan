"use client";

import { ArrowRightLeft, PackagePlus } from "lucide-react";
import { useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { ITEM_STATUS_LABEL } from "@/lib/order-status";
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
          Đổi trạng thái
        </Button>
      ) : null}
      {canBatch ? (
        <Button variant="outline" onClick={() => open("batch")}>
          <PackagePlus aria-hidden="true" />
          Gán đợt
        </Button>
      ) : null}

      <ActionDialog
        open={mode === "status"}
        onClose={close}
        title="Đổi trạng thái hàng"
        description={`${ids.length} dòng đã chọn.`}
        action={setItemsStatusAction}
        onSuccess={done}
        submitLabel="Áp dụng"
        pendingLabel="Đang đổi…"
        danger={needNote}
      >
        {(result) => (
          <>
            {hiddenIds}
            {targets.length === 0 ? (
              <Alert variant="warning">
                Các dòng đã chọn không có trạng thái đích chung mà bạn được phép chuyển. Hãy chọn các dòng cùng trạng thái.
              </Alert>
            ) : (
              <>
                <Field label="Chuyển sang" required error={fieldError(result, "status")}>
                  <Select name="status" value={effectiveTarget} onChange={(e) => setTarget(e.target.value)}>
                    {targets.map((s) => (
                      <option key={s} value={s}>
                        {ITEM_STATUS_LABEL[s]}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field
                  label={needNote ? "Lý do" : "Ghi chú"}
                  required={needNote}
                  hint={needNote ? "Huỷ / trả hàng bắt buộc ghi lý do." : undefined}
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
        title="Gán dòng vào đợt"
        description={`${ids.length} dòng đã chọn. Chỉ hiện các đợt đang gom hàng.`}
        action={assignBatchAction}
        onSuccess={done}
        submitLabel="Áp dụng"
        pendingLabel="Đang lưu…"
      >
        {(result) => (
          <>
            {hiddenIds}
            <Field label="Đợt" error={fieldError(result, "batchId")}>
              <Select name="batchId" defaultValue={batches[0]?.id ?? ""}>
                <option value="">— Gỡ khỏi đợt —</option>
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
