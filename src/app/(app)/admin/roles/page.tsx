import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { getT } from "@/i18n/server";
import { AdminTabs } from "../_components/admin-tabs";
import { RolesContent, RolesSkeleton } from "./_components/roles-content";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("admin.roles.title") };
}

export default async function Page() {
  const t = await getT();
  return (
    <>
      <PageHeader
        title={t("admin.roles.title")}
        titleJa="権限"
        description={t("admin.roles.description")}
      />
      <AdminTabs active="roles" />
      <Suspense fallback={<RolesSkeleton />}>
        <RolesContent />
      </Suspense>
    </>
  );
}
