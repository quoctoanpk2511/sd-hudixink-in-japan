import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { AccessDenied } from "@/components/layout/access-denied";
import { getSessionUser } from "@/components/layout/session";
import { can } from "@/lib/auth";
import { ListSkeleton } from "./_components/skeletons";
import { OrdersView, type SearchParams } from "./_components/orders-view";

export const metadata: Metadata = { title: "Đơn hàng" };

async function Content({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const user = await getSessionUser();
  if (!can(user, "order.read")) return <AccessDenied />;
  const sp = await searchParams;
  return <OrdersView user={user} sp={sp} />;
}

export default function Page({ searchParams }: { searchParams: Promise<SearchParams> }) {
  return (
    <>
      <PageHeader
        title="Đơn hàng"
        titleJa="注文"
        description="Theo dõi đơn của khách và trạng thái từng dòng hàng, từ lúc ghi nhận đến khi giao."
      />
      <Suspense fallback={<ListSkeleton />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </>
  );
}
