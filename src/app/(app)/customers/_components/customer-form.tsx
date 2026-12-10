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
import { CUSTOMER_GROUPS } from "../_lib/labels";

export type CustomerFormValues = {
  id: string;
  name: string;
  phone: string | null;
  zalo: string | null;
  facebook: string | null;
  groupCode: string;
  markupPct: number | null;
  note: string | null;
  isActive: boolean;
};

export function CustomerForm({
  action,
  customer,
}: {
  action: (fd: FormData) => Promise<ActionResult<unknown>>;
  customer?: CustomerFormValues;
}) {
  const t = useT();
  const f = useEntityAction(action);
  return (
    <form action={f.formAction} className="space-y-5" noValidate>
      {customer ? <input type="hidden" name="id" value={customer.id} /> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("masterData.customer.form.name")} required error={f.error("name")} className="sm:col-span-2">
          <Input name="name" maxLength={200} defaultValue={f.val("name", customer?.name)} />
        </Field>
        <Field label={t("masterData.customer.form.phone")} error={f.error("phone")}>
          <Input name="phone" type="tel" inputMode="tel" maxLength={30} defaultValue={f.val("phone", customer?.phone)} />
        </Field>
        <Field label="Zalo" error={f.error("zalo")}>
          <Input name="zalo" maxLength={100} defaultValue={f.val("zalo", customer?.zalo)} />
        </Field>
        <Field label="Facebook" error={f.error("facebook")}>
          <Input name="facebook" maxLength={200} defaultValue={f.val("facebook", customer?.facebook)} />
        </Field>
        <Field label={t("masterData.customer.form.group")} error={f.error("groupCode")}>
          <Select name="groupCode" defaultValue={f.val("groupCode", customer?.groupCode ?? "retail")}>
            {CUSTOMER_GROUPS.map((value) => (
              <option key={value} value={value}>
                {t(`enums.customerGroup.${value}`)}
              </option>
            ))}
          </Select>
        </Field>
        <Field
          label={t("masterData.shared.ownMarkup")}
          hint={t("masterData.customer.form.markupHint")}
          error={f.error("markupPct")}
        >
          <Input name="markupPct" inputMode="decimal" defaultValue={f.val("markupPct", customer?.markupPct)} />
        </Field>
      </div>
      <Field label={t("common.note")} error={f.error("note")}>
        <Textarea name="note" defaultValue={f.val("note", customer?.note)} />
      </Field>
      <input type="hidden" name="isActive" value="false" />
      <Checkbox
        name="isActive"
        label={t("masterData.customer.form.activeLabel")}
        defaultChecked={f.checked("isActive", customer?.isActive ?? true)}
      />
      <div className="space-y-3">
        <FormMessage result={f.result} />
        <SubmitButton pendingLabel={t("common.saving")}>
          {customer ? t("masterData.customer.form.save") : t("masterData.customer.form.create")}
        </SubmitButton>
      </div>
    </form>
  );
}
