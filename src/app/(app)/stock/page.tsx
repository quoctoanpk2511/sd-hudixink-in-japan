import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { ListPageSkeleton } from "@/components/layout/page-skeletons";
import { StockContent } from "./_components/stock-content";

export const metadata: Metadata = { title: "Hàng tồn" };

export default function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <>
      <PageHeader
        title="Hàng tồn"
        titleJa="在庫"
        description="Món khách đã từ chối báo giá. Chuyển cho khách khác, giữ nguyên giá vốn."
      />
      <Suspense fallback={<ListPageSkeleton columns={6} />}>
        <StockContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}
