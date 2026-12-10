"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Loader2 } from "lucide-react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useT } from "@/i18n/client";
import { resetPassword, sendResetCode, sendVerifyCode, verifyEmailCode, type CodeState } from "./code-actions";

function ErrorText({ state }: { state: CodeState }) {
  const t = useT();
  return state.errorKey ? (
    <p role="alert" className="rounded-md bg-shu-soft px-3 py-2 text-sm text-shu-ink">
      {t(`auth.code.errors.${state.errorKey}`)}
    </p>
  ) : null;
}

function PendingSubmit({ pending, children, ...props }: ButtonProps & { pending: boolean }) {
  return (
    <Button type="submit" size="lg" className="w-full" disabled={pending} {...props}>
      {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
      {children}
    </Button>
  );
}

function CodeInput() {
  const t = useT();
  return (
    <Field label={t("auth.code.code")} hint={t("auth.code.codeHint")} required>
      <Input
        name="code"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={10}
        className="text-center text-lg tracking-[0.4em] tabular-nums"
      />
    </Field>
  );
}

/** Xác minh email khi đăng nhập lần đầu: gửi mã, rồi nhập mã. */
export function VerifyEmailForm({ setup }: { setup: boolean }) {
  const t = useT();
  const [sent, sendAction, sending] = useActionState(sendVerifyCode, {} as CodeState);
  const [checked, checkAction, checking] = useActionState(verifyEmailCode, {} as CodeState);

  if (!sent.sent) {
    return (
      <form action={sendAction} className="space-y-4">
        <ErrorText state={sent} />
        <PendingSubmit pending={sending}>{sending ? t("auth.code.sending") : t("auth.code.send")}</PendingSubmit>
      </form>
    );
  }
  return (
    <div className="space-y-4">
      <form action={checkAction} className="space-y-4" noValidate>
        {setup ? <input type="hidden" name="setup" value="1" /> : null}
        <CodeInput />
        <ErrorText state={checked} />
        <PendingSubmit pending={checking}>{checking ? t("auth.code.checking") : t("auth.code.confirm")}</PendingSubmit>
      </form>
      <form action={sendAction} className="space-y-3">
        <ErrorText state={sent} />
        <PendingSubmit pending={sending} variant="ghost" size="md">
          {sending ? t("auth.code.sending") : t("auth.code.resend")}
        </PendingSubmit>
      </form>
    </div>
  );
}

/** Quên mật khẩu: nhập email nhận mã, rồi nhập mã + mật khẩu mới. */
export function ForgotPasswordForm() {
  const t = useT();
  const [sent, sendAction, sending] = useActionState(sendResetCode, {} as CodeState);
  const [reset, resetAction, resetting] = useActionState(resetPassword, {} as CodeState);

  return (
    <div className="space-y-4">
      {sent.sent ? (
        <form action={resetAction} className="space-y-4" noValidate>
          <input type="hidden" name="email" value={sent.email ?? ""} />
          <p className="text-sm text-ink-muted">{t("auth.code.sentTo", { email: sent.email ?? "" })}</p>
          <CodeInput />
          <Field label={t("auth.code.newPassword")} hint={t("auth.code.passwordHint")} required>
            <Input name="password" type="password" autoComplete="new-password" minLength={8} maxLength={72} />
          </Field>
          <ErrorText state={reset} />
          <PendingSubmit pending={resetting}>{resetting ? t("auth.code.checking") : t("auth.code.resetSubmit")}</PendingSubmit>
        </form>
      ) : null}
      <form action={sendAction} className="space-y-4" noValidate>
        {sent.sent ? (
          <input type="hidden" name="email" value={sent.email ?? ""} />
        ) : (
          <Field label={t("auth.email")} required>
            <Input
              name="email"
              type="email"
              inputMode="email"
              autoComplete="username"
              defaultValue={sent.email}
              placeholder={t("auth.emailPlaceholder")}
            />
          </Field>
        )}
        <ErrorText state={sent} />
        <PendingSubmit pending={sending} {...(sent.sent ? { variant: "ghost" as const, size: "md" as const } : {})}>
          {sending ? t("auth.code.sending") : sent.sent ? t("auth.code.resend") : t("auth.code.send")}
        </PendingSubmit>
      </form>
      <Link
        href="/login"
        className="flex min-h-11 items-center justify-center text-sm font-medium text-primary underline-offset-4 hover:underline"
      >
        {t("auth.code.backToLogin")}
      </Link>
    </div>
  );
}
