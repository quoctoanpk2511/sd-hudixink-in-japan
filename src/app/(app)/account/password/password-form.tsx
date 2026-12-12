"use client";

import { useActionState } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useT } from "@/i18n/client";
import { changePassword, type ChangePasswordState } from "./actions";

export function ChangePasswordForm() {
  const t = useT();
  const [state, action, pending] = useActionState(changePassword, {} as ChangePasswordState);

  return (
    // Đổi xong thì dựng lại form (key) để xoá các ô mật khẩu.
    <form key={state.done ? "done" : "edit"} action={action} className="space-y-5" noValidate>
      {state.done ? (
        <p role="status" className="flex items-start gap-2 rounded-md bg-matcha-soft px-3 py-2 text-sm text-matcha-ink">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {t("account.password.success")}
        </p>
      ) : null}
      <Field label={t("account.password.current")} required>
        <Input name="current" type="password" autoComplete="current-password" />
      </Field>
      <Field label={t("account.password.new")} hint={t("account.password.hint")} required>
        <Input name="password" type="password" autoComplete="new-password" minLength={8} maxLength={72} />
      </Field>
      <Field label={t("account.password.confirm")} required>
        <Input name="confirm" type="password" autoComplete="new-password" maxLength={72} />
      </Field>
      {state.errorKey ? (
        <p role="alert" className="rounded-md bg-shu-soft px-3 py-2 text-sm text-shu-ink">
          {t(`account.password.errors.${state.errorKey}`)}
        </p>
      ) : null}
      <Button type="submit" size="lg" className="w-full sm:w-auto" disabled={pending}>
        {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
        {pending ? t("account.password.saving") : t("account.password.submit")}
      </Button>
    </form>
  );
}
