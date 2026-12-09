import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import Link from "next/link";
import { ArrowLeft, ListChecks } from "lucide-react";
import { NewPurchaseContent } from "../_components/new-purchase-content";

export const metadata: Metadata = { title: "Đi mua" };

function Loading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Đang tải danh sách cần mua">
      <Skeleton className="h-20 w-full" />
      <Card>
        <CardContent className="grid gap-4 pt-5 sm:grid-cols-2">
          <Skeleton className="h-11" />
          <Skeleton className="h-11" />
        </CardContent>
      </Card>
      {[0, 1].map((i) => (
        <Skeleton key={i} className="h-40 w-full" />
      ))}
    </div>
  );
}

export default function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <>
      <PageHeader
        title="Đi mua"
        titleJa="買い出し"
        description="Chọn các dòng đã chốt, nhập giá mua thực tế và tạo phiếu mua."
        actions={
          <>
            <Link href="/purchases" className={buttonVariants({ variant: "outline" })}>
              <ArrowLeft aria-hidden="true" /> Phiếu mua
            </Link>
            <Link href="/purchases/shopping" className={buttonVariants({ variant: "outline" })}>
              <ListChecks aria-hidden="true" /> Danh sách đi mua
            </Link>
          </>
        }
      />
      <Suspense fallback={<Loading />}>
        <NewPurchaseContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}
