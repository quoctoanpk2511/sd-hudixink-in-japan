import type { Metadata } from "next";
import { Suspense } from "react";
import { TriangleAlert } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { Seigaiha } from "@/components/brand/seigaiha";
import { LanguageSwitch } from "@/components/layout/language-switch";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { I18nProvider } from "@/i18n/client";
import { getLocale, getT } from "@/i18n/server";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { LoginForm } from "./login-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("auth.signIn") };
}

async function Tagline() {
  const t = await getT();
  return (
    <>
      <p className="font-serif text-lg text-sidebar-muted">{t("auth.tagline")}</p>
    </>
  );
}

async function Footer() {
  const t = await getT();
  return <p className="text-xs text-sidebar-muted">{t("auth.footer")}</p>;
}

/** Thẻ đăng nhập: đọc ngôn ngữ (cookie) nên nằm trong <Suspense>. */
async function LoginCard() {
  const [t, locale] = await Promise.all([getT(), getLocale()]);
  const configured = getSupabaseEnv() !== null;
  return (
    <I18nProvider locale={locale}>
      <div className="-mt-2 mb-1 flex justify-end">
        <LanguageSwitch />
      </div>
      <Card className="shadow-pop">
        <CardHeader className="pt-7">
          <CardTitle className="text-xl">
            {t("auth.signIn")} <span lang="ja" className="ml-1 font-jp text-sm font-medium text-ink-muted">ログイン</span>
          </CardTitle>
          <CardDescription>{t("auth.subtitle")}</CardDescription>
        </CardHeader>
        <CardContent className="pb-7">
          {configured ? (
            <LoginForm />
          ) : (
            <div
              role="alert"
              className="flex gap-3 rounded-md border border-yamabuki/40 bg-yamabuki-soft p-3 text-sm text-yamabuki-ink"
            >
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <p>{t("auth.notConfigured", { from: ".env.example", to: ".env.local" })}</p>
            </div>
          )}
        </CardContent>
      </Card>
    </I18nProvider>
  );
}

export default function LoginPage() {
  return (
    <div className="grid min-h-dvh grid-rows-[auto_1fr] lg:grid-cols-[1.05fr_1fr] lg:grid-rows-1">
      <section className="relative overflow-hidden bg-sidebar text-sidebar-ink">
        <Seigaiha color="#ffffff" base="var(--color-sidebar)" opacity={0.08} />
        {/* Mobile: tiêu đề gọn */}
        <div className="relative flex items-center px-6 py-5 lg:hidden">
          <Logo size="sm" inverted />
        </div>
        {/* Desktop: panel lớn */}
        <div className="relative hidden h-full flex-col justify-between p-14 lg:flex">
          <Logo size="lg" inverted />
          <div>
            <p lang="ja" className="font-jp text-4xl leading-snug font-medium text-white xl:text-5xl">
              日本から、
              <br />
              心を込めて
            </p>
            <div aria-hidden="true" className="my-6 h-[3px] w-12 rounded-full bg-shu" />
            <Suspense fallback={<Skeleton className="h-6 w-56 bg-sidebar-hover/70" />}>
              <Tagline />
            </Suspense>
          </div>
          <Suspense fallback={null}>
            <Footer />
          </Suspense>
        </div>
      </section>

      <main className="flex items-center justify-center px-4 py-10 sm:px-6">
        <div className="animate-fade-up w-full max-w-sm">
          <Suspense fallback={<Skeleton className="h-80 w-full" />}>
            <LoginCard />
          </Suspense>
        </div>
      </main>
    </div>
  );
}
