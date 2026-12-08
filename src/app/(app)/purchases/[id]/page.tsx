import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { PurchaseDetail } from "../_components/purchase-detail";

export const metadata: Metadata = { title: "Chi tiết phiếu mua" };

function DetailSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Đang tải phiếu mua">
      <Skeleton className="h-28 w-full" />
      <Skeleton className="h-64 w-full" />
    </div>
  );
}

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return (
    <>
      <PageHeader
        title="Phiếu mua"
        titleJa="仕入"
        actions={
          <Link href="/purchases" className={buttonVariants({ variant: "outline" })}>
            <ArrowLeft aria-hidden="true" /> Danh sách
          </Link>
        }
      />
      <Suspense fallback={<DetailSkeleton />}>
        <PurchaseDetail params={params} />
      </Suspense>
    </>
  );
}
