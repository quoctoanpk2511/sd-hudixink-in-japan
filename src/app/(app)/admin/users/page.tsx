import type { Metadata } from "next";
import { Suspense } from "react";
import { HeaderSkeleton } from "@/components/layout/page-skeletons";
import { getT } from "@/i18n/server";
import { AdminFrame } from "../_components/admin-tabs";
import { UsersContent, UsersSkeleton } from "./_components/users-content";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("nav.users") };
}

export default async function Page() {
  const t = await getT();
  return (
    <>
      <Suspense
        fallback={
          <>
            <HeaderSkeleton />
            <UsersSkeleton />
          </>
        }
      >
        <AdminFrame active="users" title={t("nav.users")} titleJa="利用者" description={t("admin.users.description")}>
          <UsersContent />
        </AdminFrame>
      </Suspense>
    </>
  );
}
