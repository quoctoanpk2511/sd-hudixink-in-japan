"use client";

import { useActionState } from "react";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { Input } from "@/components/ui/input";
import { useT } from "@/i18n/client";
import { SubmitButton } from "@/components/ui/submit-button";
import type { ActionResult } from "@/lib/action-result";
import { updateFxRateAction } from "../actions";

export function FxForm({ current }: { current: number }) {
  const t = useT();
  const [state, action] = useActionState<ActionResult | null, FormData>(updateFxRateAction, null);
  const fieldError = state && !state.ok ? state.fieldErrors?.fxRate : undefined;

  return (
    <form action={action} className="space-y-4" noValidate>
      <div key={current} className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <Field
          label={t("settings.fx.newRate")}
          hint={t("settings.fx.hint")}
          error={fieldError}
          className="sm:max-w-xs sm:flex-1"
        >
          <Input name="fxRate" inputMode="decimal" defaultValue={String(current)} autoComplete="off" />
        </Field>
        <SubmitButton pendingLabel={t("common.saving")}>{t("settings.fx.submit")}</SubmitButton>
      </div>
      <FormMessage result={state} />
    </form>
  );
}
