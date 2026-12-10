import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { AccessDenied } from "@/components/layout/access-denied";
import { getSessionUser } from "@/components/layout/session";
import { getT } from "@/i18n/server";
import { can } from "@/lib/auth";
import { ListSkeleton } from "./_components/skeletons";
import { OrdersView, type SearchParams } from "./_components/orders-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("nav.orders") };
}

async function Content({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const user = await getSessionUser();
  if (!can(user, "order.read")) return <AccessDenied />;
  const sp = await searchParams;
  return <OrdersView user={user} sp={sp} />;
}

export default async function Page({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const t = await getT();
  return (
    <>
      <PageHeader title={t("nav.orders")} titleJa="注文" description={t("orders.description")} />
      <Suspense fallback={<ListSkeleton />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </>
  );
}
