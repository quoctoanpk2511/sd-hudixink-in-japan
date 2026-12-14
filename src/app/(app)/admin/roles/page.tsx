import type { Metadata } from "next";
import { Suspense } from "react";
import { HeaderSkeleton } from "@/components/layout/page-skeletons";
import { getT } from "@/i18n/server";
import { AdminFrame } from "../_components/admin-tabs";
import { RolesContent, RolesSkeleton } from "./_components/roles-content";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("admin.roles.title") };
}

export default async function Page() {
  const t = await getT();
  return (
    <>
      <Suspense
        fallback={
          <>
            <HeaderSkeleton />
            <RolesSkeleton />
          </>
        }
      >
        <AdminFrame active="roles" title={t("admin.roles.title")} titleJa="権限" description={t("admin.roles.description")}>
          <RolesContent />
        </AdminFrame>
      </Suspense>
    </>
  );
}
