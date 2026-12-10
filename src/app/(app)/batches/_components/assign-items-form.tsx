"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { SubmitButton } from "@/components/ui/submit-button";
import { useT } from "@/i18n/client";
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
  const t = useT();
  // Form luôn mount (kể cả khi hết dòng) để không mất thông báo "Đã thêm … vào đợt".
  return (
    <ActionForm action={assignItemsAction} resetOnSuccess>
      <input type="hidden" name="batchId" value={batchId} />
      {rows.length === 0 ? (
        <p className="py-6 text-center text-sm text-ink-muted">
          {t("batches.assign.none")}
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
                        {t("batches.assign.rowMeta", { so: r.soNumber, customer: r.customer, qty: r.qty })}
                      </span>
                    </span>
                  }
                />
              </li>
            ))}
          </ul>
          <SubmitButton pendingLabel={t("batches.assign.adding")} className="w-full sm:w-auto">
            {t("batches.assign.submit")}
          </SubmitButton>
        </>
      )}
    </ActionForm>
  );
}
