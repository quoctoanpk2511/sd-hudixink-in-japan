"use client";

import { useActionState } from "react";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { useT } from "@/i18n/client";
import type { ActionResult } from "@/lib/action-result";
import { updateMarkupAction } from "../actions";

export type MarkupValues = { defaultPct: number; retail: number | null; wholesale: number | null; family: number | null };

export function MarkupForm({ values }: { values: MarkupValues }) {
  const t = useT();
  const [state, action] = useActionState<ActionResult | null, FormData>(updateMarkupAction, null);
  const err = (k: string) => (state && !state.ok ? state.fieldErrors?.[k] : undefined);

  return (
    <form action={action} className="space-y-6" noValidate>
      {/* key ở đây (không ở form): có giá trị mới thì dựng lại ô nhập mà vẫn giữ thông báo "Đã lưu". */}
      <div key={JSON.stringify(values)} className="grid gap-5 sm:grid-cols-2">
        <Field label={t("settings.markup.default")} required error={err("defaultMarkupPct")}>
          <Input name="defaultMarkupPct" inputMode="decimal" defaultValue={String(values.defaultPct)} />
        </Field>
        {(["retail", "wholesale", "family"] as const).map((g) => (
          <Field key={g} label={t("settings.markup.group", { group: t(`enums.customerGroup.${g}`) })} hint={t("settings.markup.groupHint")} error={err(g)}>
            <Input name={g} inputMode="decimal" defaultValue={values[g] == null ? "" : String(values[g])} />
          </Field>
        ))}
      </div>
      <FormMessage result={state} />
      <SubmitButton pendingLabel={t("common.saving")}>{t("settings.markup.submit")}</SubmitButton>
    </form>
  );
}
