import type { Metadata } from "next";
import Link from "next/link";
import { getT } from "@/i18n/server";
import { isEmailEnabled } from "@/lib/email-auth";
import { AuthCard, AuthShell } from "../auth-shell";
import { ForgotPasswordForm } from "../code-forms";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("auth.code.forgotTitle") };
}

async function ForgotCard() {
  const t = await getT();
  const enabled = await isEmailEnabled();
  return (
    <AuthCard
      title={t("auth.code.forgotTitle")}
      titleJa="再設定"
      description={enabled ? t("auth.code.forgotDescription") : t("auth.code.errors.disabled")}
    >
      {enabled ? (
        <ForgotPasswordForm />
      ) : (
        <Link href="/login" className="inline-flex min-h-11 items-center text-sm font-medium text-primary hover:underline">
          {t("auth.code.backToLogin")}
        </Link>
      )}
    </AuthCard>
  );
}

export default function Page() {
  return (
    <AuthShell>
      <ForgotCard />
    </AuthShell>
  );
}
