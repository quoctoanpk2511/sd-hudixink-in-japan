"use client";

import { useActionState, useRef } from "react";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { Input } from "@/components/ui/input";
import { useT } from "@/i18n/client";
import { SubmitButton } from "@/components/ui/submit-button";
import type { ActionResult } from "@/lib/action-result";
import { createRoleAction } from "../actions";

export function CreateRoleForm() {
  const t = useT();
  const formRef = useRef<HTMLFormElement>(null);
  const [state, action] = useActionState<ActionResult | null, FormData>(async (prev, fd) => {
    const res = await createRoleAction(prev, fd);
    if (res.ok) formRef.current?.reset();
    return res;
  }, null);
  const err = (k: string) => (state && !state.ok ? state.fieldErrors?.[k] : undefined);

  return (
    <form ref={formRef} action={action} className="space-y-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label={t("admin.roles.form.code")} required hint={t("admin.roles.form.codeHint")} error={err("code")}>
          <Input name="code" placeholder={t("admin.roles.form.codePlaceholder")} autoComplete="off" />
        </Field>
        <Field label={t("admin.roles.form.name")} required error={err("name")}>
          <Input name="name" autoComplete="off" />
        </Field>
        <Field label={t("admin.roles.form.description")} error={err("description")}>
          <Input name="description" autoComplete="off" />
        </Field>
      </div>
      <FormMessage result={state} successFallback={t("admin.roles.form.createdFallback")} />
      <SubmitButton pendingLabel={t("admin.roles.form.creating")}>{t("admin.roles.form.submit")}</SubmitButton>
    </form>
  );
}
