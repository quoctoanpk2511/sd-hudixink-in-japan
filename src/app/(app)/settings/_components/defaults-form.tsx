"use client";

import { useActionState } from "react";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { Input } from "@/components/ui/input";
import { MoneyInput } from "@/components/ui/money-input";
import { Select } from "@/components/ui/select";
import { useT } from "@/i18n/client";
import { SubmitButton } from "@/components/ui/submit-button";
import type { ActionResult } from "@/lib/action-result";
import { updateDefaultsAction } from "../actions";

export type DefaultsValues = {
  defaultMarkupPct: number;
  priceRoundingVnd: number;
  defaultPackingPerUnitVnd: number;
  defaultDepositPct: number;
  defaultCarrierId: string | null;
  defaultWeightBasis: string;
  defaultVolumetricDivisor: number;
  defaultAllocationMethod: string;
};

export function DefaultsForm({
  values,
  carriers,
}: {
  values: DefaultsValues;
  carriers: { id: string; name: string }[];
}) {
  const t = useT();
  const [state, action] = useActionState<ActionResult | null, FormData>(updateDefaultsAction, null);
  const err = (k: string) => (state && !state.ok ? state.fieldErrors?.[k] : undefined);

  return (
    <form action={action} className="space-y-6" noValidate>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label={t("settings.defaults.markup")} hint={t("settings.defaults.markupHint")} error={err("defaultMarkupPct")}>
          <Input name="defaultMarkupPct" inputMode="decimal" defaultValue={String(values.defaultMarkupPct)} />
        </Field>
        <Field label={t("settings.defaults.rounding")} hint={t("settings.defaults.roundingHint")} error={err("priceRoundingVnd")}>
          <MoneyInput name="priceRoundingVnd" defaultValue={values.priceRoundingVnd} />
        </Field>
        <Field label={t("settings.defaults.packing")} error={err("defaultPackingPerUnitVnd")}>
          <MoneyInput name="defaultPackingPerUnitVnd" defaultValue={values.defaultPackingPerUnitVnd} />
        </Field>
        <Field label={t("settings.defaults.deposit")} hint={t("settings.defaults.depositHint")} error={err("defaultDepositPct")}>
          <Input name="defaultDepositPct" inputMode="decimal" defaultValue={String(values.defaultDepositPct)} />
        </Field>
        <Field label={t("settings.defaults.carrier")} hint={t("settings.defaults.carrierHint")} error={err("defaultCarrierId")}>
          <Select name="defaultCarrierId" defaultValue={values.defaultCarrierId ?? ""}>
            <option value="">{t("settings.value.notSelected")}</option>
            {carriers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("settings.defaults.weightBasis")} error={err("defaultWeightBasis")}>
          <Select name="defaultWeightBasis" defaultValue={values.defaultWeightBasis}>
            <option value="actual">{t("settings.defaults.weightActual")}</option>
            <option value="volumetric">{t("settings.defaults.weightVolumetric")}</option>
            <option value="max">{t("settings.defaults.weightMax")}</option>
          </Select>
        </Field>
        <Field label={t("settings.defaults.divisor")} hint={t("settings.defaults.divisorHint")} error={err("defaultVolumetricDivisor")}>
          <Input name="defaultVolumetricDivisor" inputMode="numeric" defaultValue={String(values.defaultVolumetricDivisor)} />
        </Field>
        <Field label={t("settings.defaults.allocation")} error={err("defaultAllocationMethod")}>
          <Select name="defaultAllocationMethod" defaultValue={values.defaultAllocationMethod}>
            <option value="by_weight">{t("settings.defaults.allocByWeight")}</option>
            <option value="by_qty">{t("settings.defaults.allocByQty")}</option>
            <option value="manual">{t("settings.defaults.allocManual")}</option>
          </Select>
        </Field>
      </div>
      <FormMessage result={state} />
      <SubmitButton pendingLabel={t("common.saving")}>{t("settings.defaults.submit")}</SubmitButton>
    </form>
  );
}
