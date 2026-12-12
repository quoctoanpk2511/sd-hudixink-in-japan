import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { getT } from "@/i18n/server";
import { SettingsContent, SettingsSkeleton } from "./_components/settings-content";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("nav.settings") };
}

type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function Page({ searchParams }: { searchParams: SP }) {
  const t = await getT();
  return (
    <>
      <PageHeader
        title={t("nav.settings")}
        titleJa="設定"
        description={t("settings.description")}
      />
      <Suspense fallback={<SettingsSkeleton />}>
        <SettingsContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}
