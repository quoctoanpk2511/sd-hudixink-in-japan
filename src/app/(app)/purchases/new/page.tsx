import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { getT } from "@/i18n/server";
import Link from "next/link";
import { ArrowLeft, ListChecks } from "lucide-react";
import { NewPurchaseContent } from "../_components/new-purchase-content";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("purchases.list.shop") };
}

function Loading({ label }: { label: string }) {
  return (
    <div className="space-y-6" aria-busy="true" aria-label={label}>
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

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const t = await getT();
  return (
    <>
      <PageHeader
        title={t("purchases.list.shop")}
        titleJa="買い出し"
        description={t("purchases.new.description")}
        actions={
          <>
            <Link href="/purchases" className={buttonVariants({ variant: "outline" })}>
              <ArrowLeft aria-hidden="true" /> {t("nav.purchases")}
            </Link>
            <Link href="/purchases/shopping" className={buttonVariants({ variant: "outline" })}>
              <ListChecks aria-hidden="true" /> {t("purchases.list.requisition")}
            </Link>
          </>
        }
      />
      <Suspense fallback={<Loading label={t("purchases.new.loading")} />}>
        <NewPurchaseContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}
