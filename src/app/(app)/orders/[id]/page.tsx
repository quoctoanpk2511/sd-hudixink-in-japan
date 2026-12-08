import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { AccessDenied } from "@/components/layout/access-denied";
import { getSessionUser } from "@/components/layout/session";
import { can } from "@/lib/auth";
import { OrderDetail } from "../_components/order-detail";
import { DetailSkeleton } from "../_components/skeletons";

export const metadata: Metadata = { title: "Chi tiết đơn hàng" };

async function Content({ params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!can(user, "order.read")) return <AccessDenied />;
  const { id } = await params;
  return <OrderDetail user={user} orderId={id} />;
}

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return (
    <>
      <Link
        href="/orders"
        className="-mt-2 mb-3 inline-flex min-h-11 items-center gap-1.5 text-sm text-ink-muted hover:text-ink"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        Danh sách đơn
      </Link>
      <PageHeader title="Đơn hàng" titleJa="注文" />
      <Suspense fallback={<DetailSkeleton />}>
        <Content params={params} />
      </Suspense>
    </>
  );
}
