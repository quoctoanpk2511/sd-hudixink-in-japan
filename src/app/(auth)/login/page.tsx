import type { Metadata } from "next";
import Link from "next/link";
import { TriangleAlert } from "lucide-react";
import { getT } from "@/i18n/server";
import { isEmailEnabled } from "@/lib/email-auth";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { AuthCard, AuthShell } from "../auth-shell";
import { LoginForm } from "./login-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("auth.signIn") };
}

/** Thẻ đăng nhập: đọc ngôn ngữ (cookie) nên nằm trong <Suspense>. */
async function LoginCard() {
  const t = await getT();
  const configured = getSupabaseEnv() !== null;
  return (
    <AuthCard title={t("auth.signIn")} titleJa="ログイン" description={t("auth.subtitle")}>
      {configured ? (
        <>
          <LoginForm />
          {(await isEmailEnabled()) ? (
            <Link
              href="/forgot-password"
              className="mt-2 flex min-h-11 items-center justify-center text-sm font-medium text-primary underline-offset-4 hover:underline"
            >
              {t("auth.code.forgot")}
            </Link>
          ) : null}
        </>
      ) : (
        <div
          role="alert"
          className="flex gap-3 rounded-md border border-yamabuki/40 bg-yamabuki-soft p-3 text-sm text-yamabuki-ink"
        >
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p>{t("auth.notConfigured", { from: ".env.example", to: ".env.local" })}</p>
        </div>
      )}
    </AuthCard>
  );
}

export default function LoginPage() {
  return (
    <AuthShell>
      <LoginCard />
    </AuthShell>
  );
}
