import { Trash2 } from "lucide-react";
import type { ActionResult } from "@/lib/action-result";
import { SubmitButton } from "@/components/ui/submit-button";
import { ActionForm } from "./action-form";

/** Nút xoá một bản ghi con (thùng / chi phí) qua Server Action nhận batchId + một id. */
export function DeleteButton({
  action,
  batchId,
  idName,
  idValue,
  label,
}: {
  action: (prev: ActionResult<unknown> | null, fd: FormData) => Promise<ActionResult<unknown> | null>;
  batchId: string;
  idName: string;
  idValue: string;
  label: string;
}) {
  return (
    <ActionForm action={action} className="inline-block">
      <input type="hidden" name="batchId" value={batchId} />
      <input type="hidden" name={idName} value={idValue} />
      <SubmitButton variant="ghost" size="icon" aria-label={label} title={label}>
        <Trash2 aria-hidden="true" />
      </SubmitButton>
    </ActionForm>
  );
}
