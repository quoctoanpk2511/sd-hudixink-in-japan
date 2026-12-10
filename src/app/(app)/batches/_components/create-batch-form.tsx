"use client";

import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import { Textarea } from "@/components/ui/textarea";
import { useT } from "@/i18n/client";
import { createBatchAction } from "../actions";
import { ActionForm } from "./action-form";

export function CreateBatchForm({ carriers }: { carriers: { id: string; name: string }[] }) {
  const t = useT();
  return (
    <ActionForm action={createBatchAction}>
      <Field label={t("batches.settings.name")} required hint={t("batches.create.nameHint")}>
        <Input name="name" maxLength={200} autoComplete="off" />
      </Field>
      <Field label={t("nav.carriers")} hint={t("batches.create.carrierHint")}>
        <Select name="carrierId" defaultValue="">
          <option value="">{t("batches.create.notChosen")}</option>
          {carriers.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={t("common.note")}>
        <Textarea name="note" rows={2} />
      </Field>
      <SubmitButton pendingLabel={t("batches.create.creating")} className="w-full sm:w-auto">
        {t("batches.create.submit")}
      </SubmitButton>
    </ActionForm>
  );
}
