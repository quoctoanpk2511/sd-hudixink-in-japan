"use client";

import { useState } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { Input } from "@/components/ui/input";
import { MoneyInput } from "@/components/ui/money-input";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import { Textarea } from "@/components/ui/textarea";
import { useT } from "@/i18n/client";
import type { ActionResult } from "@/lib/action-result";
import { useEntityAction } from "../../products/_components/use-entity-action";
import { CURRENCY_LABEL, WEIGHT_BASES } from "../_lib/labels";

export type CarrierFormValues = {
  id: string;
  name: string;
  contact: string | null;
  ratePerKg: number | null;
  rateCurrency: string;
  weightBasis: string;
  volumetricDivisor: number;
  minFee: number | null;
  leadTimeDays: number | null;
  trackingUrlTpl: string | null;
  note: string | null;
  isActive: boolean;
};

export function CarrierForm({
  action,
  carrier,
}: {
  action: (fd: FormData) => Promise<ActionResult<unknown>>;
  carrier?: CarrierFormValues;
}) {
  const t = useT();
  const f = useEntityAction(action);
  const [currency, setCurrency] = useState(carrier?.rateCurrency ?? "VND");
  const [basis, setBasis] = useState(carrier?.weightBasis ?? "actual");
  const suffix = currency === "JPY" ? "¥" : "₫";
  const usesVolume = basis !== "actual";

  return (
    <form action={f.formAction} className="space-y-5" noValidate>
      {carrier ? <input type="hidden" name="id" value={carrier.id} /> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("masterData.carrier.form.name")} required error={f.error("name")}>
          <Input name="name" maxLength={200} defaultValue={f.val("name", carrier?.name)} />
        </Field>
        <Field label={t("masterData.carrier.form.contact")} error={f.error("contact")}>
          <Input name="contact" maxLength={500} placeholder={t("masterData.carrier.form.contactPlaceholder")} defaultValue={f.val("contact", carrier?.contact)} />
        </Field>
        <Field label={t("masterData.carrier.form.currency")} error={f.error("rateCurrency")}>
          <Select name="rateCurrency" value={currency} onChange={(e) => setCurrency(e.target.value)}>
            {Object.entries(CURRENCY_LABEL).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("masterData.carrier.form.ratePerKg", { currency: suffix })} error={f.error("ratePerKg")}>
          <Input name="ratePerKg" inputMode="decimal" defaultValue={f.val("ratePerKg", carrier?.ratePerKg)} />
        </Field>
        <Field label={t("masterData.carrier.form.weightBasis")} error={f.error("weightBasis")}>
          <Select name="weightBasis" value={basis} onChange={(e) => setBasis(e.target.value)}>
            {WEIGHT_BASES.map((value) => (
              <option key={value} value={value}>
                {t(`enums.weightBasis.${value}`)}
              </option>
            ))}
          </Select>
        </Field>
        <Field
          label={t("masterData.carrier.form.divisor")}
          hint={usesVolume ? t("masterData.carrier.form.divisorHintUsed") : t("masterData.carrier.form.divisorHintUnused")}
          error={f.error("volumetricDivisor")}
        >
          <Input
            name="volumetricDivisor"
            inputMode="numeric"
            defaultValue={f.val("volumetricDivisor", carrier?.volumetricDivisor ?? 6000)}
          />
        </Field>
        <Field label={t("masterData.carrier.form.minFee", { currency: suffix })} hint={t("masterData.carrier.form.minFeeHint")} error={f.error("minFee")}>
          <MoneyInput name="minFee" suffix={suffix} defaultValue={carrier?.minFee ?? null} />
        </Field>
        <Field label={t("masterData.carrier.form.leadTime")} error={f.error("leadTimeDays")}>
          <Input name="leadTimeDays" inputMode="numeric" defaultValue={f.val("leadTimeDays", carrier?.leadTimeDays)} />
        </Field>
        <Field
          label={t("masterData.carrier.form.trackingUrl")}
          hint={t("masterData.carrier.form.trackingUrlHint")}
          error={f.error("trackingUrlTpl")}
          className="sm:col-span-2"
        >
          <Input name="trackingUrlTpl" inputMode="url" maxLength={1000} defaultValue={f.val("trackingUrlTpl", carrier?.trackingUrlTpl)} />
        </Field>
      </div>
      <Field label={t("common.note")} error={f.error("note")}>
        <Textarea name="note" defaultValue={f.val("note", carrier?.note)} />
      </Field>
      <input type="hidden" name="isActive" value="false" />
      <Checkbox
        name="isActive"
        label={t("masterData.carrier.form.activeLabel")}
        defaultChecked={f.checked("isActive", carrier?.isActive ?? true)}
      />
      <div className="space-y-3">
        <FormMessage result={f.result} />
        <SubmitButton pendingLabel={t("common.saving")}>
          {carrier ? t("masterData.carrier.form.save") : t("masterData.carrier.form.create")}
        </SubmitButton>
      </div>
    </form>
  );
}
