"use client";

import Link from "next/link";
import { useActionState } from "react";
import { buttonVariants } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";
import { useT } from "@/i18n/client";
import { updateEmailEnabledAction } from "../actions";

/** Bật / tắt xác minh email. Chưa xác minh email của mình thì phải thử trước. */
export function EmailForm({ enabled, verified }: { enabled: boolean; verified: boolean }) {
  const t = useT();
  const [state, action] = useActionState(updateEmailEnabledAction, null);
  return (
    <div className="space-y-3">
      {!enabled && !verified ? (
        <>
          <p className="text-sm text-ink-muted">{t("settings.email.verifyFirst")}</p>
          <Link href="/verify-email?setup=1" className={buttonVariants({ variant: "secondary" })}>
            {t("settings.email.test")}
          </Link>
        </>
      ) : (
        <form action={action} className="space-y-3">
          <input type="hidden" name="enabled" value={enabled ? "false" : "true"} />
          <SubmitButton variant={enabled ? "outline" : "primary"} pendingLabel={t("common.saving")}>
            {enabled ? t("settings.email.turnOff") : t("settings.email.turnOn")}
          </SubmitButton>
        </form>
      )}
      <FormMessage result={state} />
    </div>
  );
}
