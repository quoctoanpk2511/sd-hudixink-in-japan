import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { getT } from "@/i18n/server";
import { AdminTabs } from "../_components/admin-tabs";
import { UsersContent, UsersSkeleton } from "./_components/users-content";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("nav.users") };
}

export default async function Page() {
  const t = await getT();
  return (
    <>
      <PageHeader
        title={t("nav.users")}
        titleJa="利用者"
        description={t("admin.users.description")}
      />
      <AdminTabs active="users" />
      <Suspense fallback={<UsersSkeleton />}>
        <UsersContent />
      </Suspense>
    </>
  );
}
