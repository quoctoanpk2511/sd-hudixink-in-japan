"use client";

import { useT } from "@/i18n/client";
import { Field } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import type { OwnerOption } from "@/lib/owners";

/** Chọn người phụ trách (gửi field `ownerId`). Người phụ trách cũ đã bị khoá vẫn hiện để không bị đổi ngầm. */
export function OwnerSelect({
  owners,
  defaultValue,
  currentName,
  hint,
  error,
}: {
  owners: OwnerOption[];
  defaultValue: string | null;
  currentName?: string | null;
  hint?: string;
  error?: string;
}) {
  const t = useT();
  const missing = defaultValue && !owners.some((o) => o.id === defaultValue);
  return (
    <Field label={t("orders.detail.owner")} hint={hint} error={error}>
      <Select name="ownerId" defaultValue={defaultValue ?? ""}>
        {defaultValue ? null : <option value="">—</option>}
        {missing ? <option value={defaultValue}>{currentName ?? "—"}</option> : null}
        {owners.map((o) => (
          <option key={o.id} value={o.id}>
            {o.name}
          </option>
        ))}
      </Select>
    </Field>
  );
}
