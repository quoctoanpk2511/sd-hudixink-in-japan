import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { QuotesContent } from "./_components/quotes-content";

export const metadata: Metadata = { title: "Báo giá" };

function QuotesSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Đang tải báo giá">
      <div className="flex gap-2 border-b border-line pb-2">
        <Skeleton className="h-8 w-32" />
        <Skeleton className="h-8 w-44" />
      </div>
      {[0, 1].map((i) => (
        <Card key={i}>
          <CardContent className="space-y-4 pt-5">
            <Skeleton className="h-5 w-48" />
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

export default function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <>
      <PageHeader
        title="Báo giá"
        titleJa="見積"
        description="Chốt giá bán từ giá gợi ý, gửi cho khách và ghi nhận phản hồi."
      />
      <Suspense fallback={<QuotesSkeleton />}>
        <QuotesContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}
