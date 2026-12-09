import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ListChecks, Plus } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { PurchasesList } from "./_components/purchases-list";

export const metadata: Metadata = { title: "Phiếu mua" };

function ListSkeleton() {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Đang tải phiếu mua">
      {[0, 1, 2, 3].map((i) => (
        <Skeleton key={i} className="h-14 w-full" />
      ))}
    </div>
  );
}

export default function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <>
      <PageHeader
        title="Phiếu mua"
        titleJa="仕入"
        description="Các lần đi mua ở Nhật; tỷ giá được chốt trên từng phiếu."
        actions={
          <>
            <Link href="/purchases/shopping" className={buttonVariants({ variant: "outline" })}>
              <ListChecks aria-hidden="true" /> Danh sách đi mua
            </Link>
            <Link href="/purchases/new" className={buttonVariants()}>
              <Plus aria-hidden="true" /> Đi mua
            </Link>
          </>
        }
      />
      <Suspense fallback={<ListSkeleton />}>
        <PurchasesList searchParams={searchParams} />
      </Suspense>
    </>
  );
}
