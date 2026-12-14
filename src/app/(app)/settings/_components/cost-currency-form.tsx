"use client";

import { useActionState } from "react";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import { useT } from "@/i18n/client";
import type { ActionResult } from "@/lib/action-result";
import type { CostCurrency } from "@/lib/cost-currency";
import { updatePurchaseCurrencyAction } from "../actions";

/** Chọn tiền tệ nhập giá mua (chỉ hiện cho người có settings.write). */
export function CostCurrencyForm({ current }: { current: CostCurrency }) {
  const t = useT();
  const [state, action] = useActionState<ActionResult | null, FormData>(updatePurchaseCurrencyAction, null);
  const fieldError = state && !state.ok ? state.fieldErrors?.purchaseCurrency : undefined;

  return (
    <form action={action} className="space-y-4" noValidate>
      <div key={current} className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <Field
          label={t("settings.costCurrency.label")}
          hint={t("settings.costCurrency.hintJpy")}
          error={fieldError}
          className="sm:max-w-xs sm:flex-1"
        >
          <Select name="purchaseCurrency" defaultValue={current}>
            <option value="VND">{t("settings.costCurrency.optionVnd")}</option>
            <option value="JPY">{t("settings.costCurrency.optionJpy")}</option>
          </Select>
        </Field>
        <SubmitButton pendingLabel={t("common.saving")}>{t("settings.costCurrency.submit")}</SubmitButton>
      </div>
      <FormMessage result={state} />
    </form>
  );
}
