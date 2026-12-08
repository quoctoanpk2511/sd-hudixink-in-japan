import type { Metadata } from "next";
import { Suspense } from "react";
import { getSessionUser } from "@/components/layout/session";
import { PageHeader } from "@/components/layout/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { Dashboard, DashboardSkeleton } from "./_dashboard/dashboard";

export const metadata: Metadata = { title: "Tổng quan" };

async function Greeting() {
  const user = await getSessionUser();
  const name = user.fullName.trim().split(/\s+/).at(-1) ?? user.fullName;
  return <>Xin chào, {name}</>;
}

export default function DashboardPage() {
  return (
    <>
      <PageHeader
        title="Tổng quan"
        titleJa="概要"
        description="Bức tranh nhanh về đơn hàng, báo giá, thanh toán và đợt hàng."
      />
      <p className="animate-fade-up mb-6 font-serif text-xl text-ink">
        <Suspense fallback={<Skeleton className="inline-block h-6 w-48 align-middle" />}>
          <Greeting />
        </Suspense>
      </p>
      <Suspense fallback={<DashboardSkeleton />}>
        <Dashboard />
      </Suspense>
    </>
  );
}
