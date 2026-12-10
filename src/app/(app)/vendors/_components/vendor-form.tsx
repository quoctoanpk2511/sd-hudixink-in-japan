"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import { Textarea } from "@/components/ui/textarea";
import { useT } from "@/i18n/client";
import type { ActionResult } from "@/lib/action-result";
import { useEntityAction } from "../../products/_components/use-entity-action";
import { VENDOR_TYPES } from "../_lib/labels";

export type VendorFormValues = {
  id: string;
  name: string;
  type: string;
  url: string | null;
  address: string | null;
  taxFree: boolean;
  note: string | null;
  isActive: boolean;
};

export function VendorForm({
  action,
  vendor,
}: {
  action: (fd: FormData) => Promise<ActionResult<unknown>>;
  vendor?: VendorFormValues;
}) {
  const t = useT();
  const f = useEntityAction(action);
  return (
    <form action={f.formAction} className="space-y-5" noValidate>
      {vendor ? <input type="hidden" name="id" value={vendor.id} /> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("masterData.vendor.form.name")} required error={f.error("name")}>
          <Input name="name" maxLength={200} placeholder="Matsumoto Kiyoshi, Rakuten…" defaultValue={f.val("name", vendor?.name)} />
        </Field>
        <Field label={t("masterData.vendor.form.type")} error={f.error("type")}>
          <Select name="type" defaultValue={f.val("type", vendor?.type ?? "store")}>
            {VENDOR_TYPES.map((value) => (
              <option key={value} value={value}>
                {t(`enums.vendorType.${value}`)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("masterData.vendor.form.url")} error={f.error("url")}>
          <Input name="url" type="url" inputMode="url" maxLength={1000} defaultValue={f.val("url", vendor?.url)} />
        </Field>
        <Field label={t("masterData.vendor.form.address")} error={f.error("address")}>
          <Input name="address" maxLength={500} defaultValue={f.val("address", vendor?.address)} />
        </Field>
      </div>
      <Field label={t("common.note")} error={f.error("note")}>
        <Textarea name="note" defaultValue={f.val("note", vendor?.note)} />
      </Field>
      <div className="flex flex-wrap gap-x-6">
        <input type="hidden" name="taxFree" value="false" />
        <Checkbox name="taxFree" label={t("masterData.vendor.form.taxFree")} defaultChecked={f.checked("taxFree", vendor?.taxFree ?? false)} />
        <input type="hidden" name="isActive" value="false" />
        <Checkbox
          name="isActive"
          label={t("masterData.vendor.form.activeLabel")}
          defaultChecked={f.checked("isActive", vendor?.isActive ?? true)}
        />
      </div>
      <div className="space-y-3">
        <FormMessage result={f.result} />
        <SubmitButton pendingLabel={t("common.saving")}>
          {vendor ? t("masterData.vendor.form.save") : t("masterData.vendor.form.create")}
        </SubmitButton>
      </div>
    </form>
  );
}
