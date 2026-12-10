"use client";

import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { MoneyInput } from "@/components/ui/money-input";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import { Textarea } from "@/components/ui/textarea";
import { useT } from "@/i18n/client";
import { updateBatchAction } from "../actions";
import { ALLOCATION_METHODS, RATE_CURRENCIES, WEIGHT_BASES } from "../_lib/meta";
import type { BatchRow } from "../_lib/queries";
import { ActionForm } from "./action-form";

export function BatchSettingsForm({
  batch,
  carriers,
  locked,
}: {
  batch: BatchRow;
  carriers: { id: string; name: string }[];
  locked: boolean;
}) {
  const t = useT();
  return (
    <ActionForm action={updateBatchAction} className="grid gap-4 sm:grid-cols-2">
      <input type="hidden" name="batchId" value={batch.id} />
      <fieldset disabled={locked} className="contents">
        <Field label={t("batches.settings.name")}>
          <Input name="name" defaultValue={batch.name ?? ""} maxLength={200} autoComplete="off" />
        </Field>
        <Field label={t("nav.carriers")}>
          <Select name="carrierId" defaultValue={batch.carrier_id ?? ""}>
            <option value="">{t("batches.settings.notChosen")}</option>
            {carriers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("batches.settings.tracking")} hint={t("batches.settings.trackingHint")}>
          <Input name="trackingNo" defaultValue={batch.tracking_no ?? ""} maxLength={100} autoComplete="off" />
        </Field>
        <Field label={t("batches.settings.shipDate")}>
          <Input name="shipDate" type="date" defaultValue={batch.ship_date ?? ""} />
        </Field>
        <Field label={t("batches.settings.eta")}>
          <Input name="eta" type="date" defaultValue={batch.eta ?? ""} />
        </Field>
        <Field label={t("batches.settings.arrivedDate")}>
          <Input name="arrivedDate" type="date" defaultValue={batch.arrived_date ?? ""} />
        </Field>
        <Field label={t("batches.settings.weightBasis")}>
          <Select name="weightBasis" defaultValue={batch.weight_basis}>
            {WEIGHT_BASES.map((w) => (
              <option key={w} value={w}>
                {t(`enums.weightBasis.${w}`)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("batches.settings.divisor")} hint={t("batches.settings.divisorHint")}>
          <Input
            name="volumetricDivisor"
            type="number"
            inputMode="numeric"
            min="1"
            step="1"
            defaultValue={batch.volumetric_divisor}
          />
        </Field>
        <Field label={t("batches.settings.ratePerKg")}>
          <Input
            name="ratePerKg"
            type="number"
            inputMode="decimal"
            min="0"
            step="any"
            defaultValue={batch.rate_per_kg ?? undefined}
          />
        </Field>
        <Field label={t("batches.settings.rateCurrency")}>
          <Select name="rateCurrency" defaultValue={batch.rate_currency}>
            {RATE_CURRENCIES.map((c) => (
              <option key={c} value={c}>
                {c === "VND" ? "VND (₫)" : "JPY (¥)"}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("batches.settings.minFee")} hint={t("batches.settings.minFeeHint")}>
          <MoneyInput name="minFee" defaultValue={batch.min_fee} suffix={batch.rate_currency === "JPY" ? "¥" : "₫"} />
        </Field>
        <Field label={t("batches.settings.allocation")}>
          <Select name="allocationMethod" defaultValue={batch.allocation_method}>
            {ALLOCATION_METHODS.map((m) => (
              <option key={m} value={m}>
                {t(`enums.allocationMethod.${m}`)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("batches.settings.actualFreight")} hint={t("batches.settings.actualFreightHint")}>
          <MoneyInput name="shippingActualVnd" defaultValue={batch.shipping_actual_vnd} />
        </Field>
        <Field label={t("common.note")} className="sm:col-span-2">
          <Textarea name="note" rows={2} defaultValue={batch.note ?? ""} />
        </Field>
      </fieldset>
      {locked ? null : (
        <div className="sm:col-span-2">
          <SubmitButton pendingLabel={t("common.saving")} className="w-full sm:w-auto">
            {t("batches.settings.submit")}
          </SubmitButton>
        </div>
      )}
    </ActionForm>
  );
}
