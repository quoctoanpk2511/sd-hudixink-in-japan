import type { Metadata } from "next";
import { Suspense } from "react";
import { HeaderSkeleton } from "@/components/layout/page-skeletons";
import { Skeleton } from "@/components/ui/skeleton";
import { getT } from "@/i18n/server";
import { AdminFrame } from "../_components/admin-tabs";
import { AuditContent } from "./_components/audit-content";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("admin.tabAudit") };
}

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const t = await getT();
  return (
    <>
      <Suspense
        fallback={
          <div className="space-y-3" aria-hidden="true">
            <HeaderSkeleton />
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-14 w-full" />
            ))}
          </div>
        }
      >
        <AdminFrame active="audit" title={t("admin.tabAudit")} titleJa="操作履歴" description={t("admin.audit.description")}>
          <AuditContent searchParams={searchParams} />
        </AdminFrame>
      </Suspense>
    </>
  );
}
