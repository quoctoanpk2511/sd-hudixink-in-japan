"use client";

import { useActionState, useRef } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useT } from "@/i18n/client";
import { SubmitButton } from "@/components/ui/submit-button";
import type { ActionResult } from "@/lib/action-result";
import { createUserAction } from "../actions";

export type RoleOption = { code: string; name: string };

export function CreateUserForm({ roles }: { roles: RoleOption[] }) {
  const t = useT();
  const formRef = useRef<HTMLFormElement>(null);
  const [state, action] = useActionState<ActionResult | null, FormData>(async (prev, fd) => {
    const res = await createUserAction(prev, fd);
    if (res.ok) formRef.current?.reset();
    return res;
  }, null);
  const err = (k: string) => (state && !state.ok ? state.fieldErrors?.[k] : undefined);

  return (
    <form ref={formRef} action={action} className="space-y-5" noValidate>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label={t("admin.users.form.fullName")} required error={err("fullName")}>
          <Input name="fullName" autoComplete="off" />
        </Field>
        <Field label={t("admin.users.form.email")} required error={err("email")}>
          <Input name="email" type="email" autoComplete="off" />
        </Field>
        <Field label={t("admin.users.form.tempPassword")} required hint={t("admin.users.form.tempPasswordHint")} error={err("password")}>
          <Input name="password" type="text" autoComplete="new-password" />
        </Field>
        <Field label={t("admin.users.form.region")} error={err("region")}>
          <Select name="region" defaultValue="">
            <option value="">{t("admin.users.form.regionNone")}</option>
            <option value="JP">{t("admin.users.form.regionJp")}</option>
            <option value="VN">{t("admin.users.form.regionVn")}</option>
          </Select>
        </Field>
      </div>
      <fieldset className="space-y-1">
        <legend className="text-sm font-medium">
          {t("admin.users.form.roles")}<span aria-hidden="true" className="ml-0.5 text-shu">*</span>
        </legend>
        <div className="flex flex-wrap gap-x-6">
          {roles.map((r) => (
            <Checkbox key={r.code} name="roleCodes" value={r.code} label={r.name} />
          ))}
        </div>
        {err("roleCodes") ? (
          <p role="alert" className="text-xs font-medium text-shu-ink">
            {err("roleCodes")}
          </p>
        ) : null}
      </fieldset>
      <FormMessage result={state} successFallback={t("admin.users.form.createdFallback")} />
      <SubmitButton pendingLabel={t("admin.users.form.creating")}>{t("admin.users.form.submit")}</SubmitButton>
    </form>
  );
}
