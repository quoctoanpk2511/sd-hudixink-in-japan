import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { AccessDenied } from "@/components/layout/access-denied";
import { getSessionUser } from "@/components/layout/session";
import { getT } from "@/i18n/server";
import { can } from "@/lib/auth";
import { ListSkeleton } from "../orders/_components/skeletons";
import { DeliveriesView } from "./deliveries-view";

type SP = Promise<Record<string, string | string[] | undefined>>;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("nav.deliveries") };
}

async function Content({ searchParams }: { searchParams: SP }) {
  const user = await getSessionUser();
  if (!can(user, { allOf: ["status.vn", "order.read"] })) return <AccessDenied />;
  return <DeliveriesView user={user} sp={await searchParams} />;
}

export default async function Page({ searchParams }: { searchParams: SP }) {
  const t = await getT();
  return (
    <>
      <PageHeader title={t("nav.deliveries")} titleJa="配達" description={t("deliveries.description")} />
      <Suspense fallback={<ListSkeleton />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </>
  );
}
