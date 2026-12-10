import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { ListPageSkeleton } from "@/components/layout/page-skeletons";
import { getT } from "@/i18n/server";
import { StockContent } from "./_components/stock-content";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("nav.stock") };
}

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const t = await getT();
  return (
    <>
      <PageHeader
        title={t("nav.stock")}
        titleJa="在庫"
        description={t("stock.description")}
      />
      <Suspense fallback={<ListPageSkeleton columns={6} />}>
        <StockContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}
