import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { LoadingText } from "@/components/layout/loading-text";
import { getT } from "@/i18n/server";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { QuotesContent } from "./_components/quotes-content";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("nav.quotes") };
}

function QuotesSkeleton() {
  return (
    <div className="space-y-6" role="status" aria-busy="true">
      <span className="sr-only">
        <LoadingText k="list" />
      </span>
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

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const t = await getT();
  return (
    <>
      <PageHeader title={t("nav.quotes")} titleJa="見積" description={t("quotes.description")} />
      <Suspense fallback={<QuotesSkeleton />}>
        <QuotesContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}
