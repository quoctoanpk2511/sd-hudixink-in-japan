"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { SubmitButton } from "@/components/ui/submit-button";
import { assignItemsAction } from "../actions";
import { ActionForm } from "./action-form";

export type AssignRow = {
  id: string;
  soNumber: string;
  customer: string;
  product: string;
  qty: number;
};

export function AssignItemsForm({ batchId, rows }: { batchId: string; rows: AssignRow[] }) {
  // Form luôn mount (kể cả khi hết dòng) để không mất thông báo "Đã thêm … vào đợt".
  return (
    <ActionForm action={assignItemsAction} resetOnSuccess>
      <input type="hidden" name="batchId" value={batchId} />
      {rows.length === 0 ? (
        <p className="py-6 text-center text-sm text-ink-muted">
          Chưa có dòng nào ở trạng thái Đã mua mà chưa thuộc đợt nào.
        </p>
      ) : (
        <>
          <ul className="divide-y divide-line rounded-md border border-line">
            {rows.map((r) => (
              <li key={r.id} className="px-3">
                <Checkbox
                  name="ids"
                  value={r.id}
                  className="w-full items-start py-1"
                  label={
                    <span className="block min-w-0">
                      <span className="block truncate font-medium">{r.product}</span>
                      <span className="block text-xs text-ink-muted">
                        {r.soNumber} · {r.customer} · SL {r.qty}
                      </span>
                    </span>
                  }
                />
              </li>
            ))}
          </ul>
          <SubmitButton pendingLabel="Đang thêm…" className="w-full sm:w-auto">
            Thêm dòng đã chọn vào đợt
          </SubmitButton>
        </>
      )}
    </ActionForm>
  );
}
