import type { Metadata } from "next";
import { Suspense } from "react";
import { getSessionUser } from "@/components/layout/session";
import { PageHeader } from "@/components/layout/page-header";
import { getT } from "@/i18n/server";
import { Skeleton } from "@/components/ui/skeleton";
import { Dashboard, DashboardSkeleton } from "./_dashboard/dashboard";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("nav.dashboard") };
}

async function Greeting() {
  const user = await getSessionUser();
  const t = await getT();
  const name = user.fullName.trim().split(/\s+/).at(-1) ?? user.fullName;
  return <>{t("dashboard.greeting", { name })}</>;
}

export default async function DashboardPage() {
  const t = await getT();
  return (
    <>
      <PageHeader
        title={t("nav.dashboard")}
        titleJa="概要"
        description={t("dashboard.description")}
      />
      <div className="animate-fade-up mb-6 font-serif text-xl text-ink">
        <Suspense fallback={<Skeleton className="inline-block h-6 w-48 align-middle" />}>
          <Greeting />
        </Suspense>
      </div>
      <Suspense fallback={<DashboardSkeleton />}>
        <Dashboard />
      </Suspense>
    </>
  );
}
