import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Button } from "@/components/ui/button";
import { getT } from "@/i18n/server";
import { getSessionEmail } from "@/lib/auth";
import { AuthCard, AuthShell } from "../auth-shell";
import { VerifyEmailForm } from "../code-forms";
import { signOut } from "../login/actions";

type SP = Promise<Record<string, string | string[] | undefined>>;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("auth.code.verifyTitle") };
}

async function VerifyCard({ searchParams }: { searchParams: SP }) {
  await connection();
  const [t, me, sp] = await Promise.all([getT(), getSessionEmail(), searchParams]);
  if (!me) redirect("/login?reason=inactive");
  const setup = sp.setup === "1";
  if (me.verified) redirect(setup ? "/settings?tab=security" : "/");
  return (
    <AuthCard title={t("auth.code.verifyTitle")} titleJa="メール認証" description={t("auth.code.verifyDescription", { email: me.email })}>
      <VerifyEmailForm setup={setup} />
      <form action={signOut} className="mt-2">
        <Button type="submit" variant="ghost" className="w-full text-ink-muted">
          {t("nav.signOut")}
        </Button>
      </form>
    </AuthCard>
  );
}

export default function Page({ searchParams }: { searchParams: SP }) {
  return (
    <AuthShell>
      <VerifyCard searchParams={searchParams} />
    </AuthShell>
  );
}
