import { Suspense, type ReactNode } from "react";
import { Logo } from "@/components/brand/logo";
import { Seigaiha } from "@/components/brand/seigaiha";
import { LanguageSwitch } from "@/components/layout/language-switch";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { I18nProvider } from "@/i18n/client";
import { getLocale, getT } from "@/i18n/server";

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

/** Thẻ giữa trang: nút ngôn ngữ, tiêu đề, nội dung. Đọc cookie nên nằm trong <Suspense>. */
export async function AuthCard({
  title,
  titleJa,
  description,
  children,
}: {
  title: string;
  titleJa: string;
  description: ReactNode;
  children: ReactNode;
}) {
  const locale = await getLocale();
  return (
    <I18nProvider locale={locale}>
      <div className="-mt-2 mb-1 flex justify-end">
        <LanguageSwitch />
      </div>
      <Card className="shadow-pop">
        <CardHeader className="pt-7">
          <CardTitle className="text-xl">
            {title} <span lang="ja" className="ml-1 font-jp text-sm font-medium text-ink-muted">{titleJa}</span>
          </CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent className="pb-7">{children}</CardContent>
      </Card>
    </I18nProvider>
  );
}

/** Khung chung của trang đăng nhập / xác minh email / quên mật khẩu. */
export function AuthShell({ children }: { children: ReactNode }) {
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
            {children}
          </Suspense>
        </div>
      </main>
    </div>
  );
}
