import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ListChecks, Plus } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getT } from "@/i18n/server";
import { PurchasesList } from "./_components/purchases-list";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("nav.purchases") };
}

function ListSkeleton({ label }: { label: string }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label={label}>
      {[0, 1, 2, 3].map((i) => (
        <Skeleton key={i} className="h-14 w-full" />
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
        title={t("nav.purchases")}
        titleJa="仕入"
        description={t("purchases.list.description")}
        actions={
          <>
            <Link href="/purchases/shopping" className={buttonVariants({ variant: "outline" })}>
              <ListChecks aria-hidden="true" /> {t("purchases.list.requisition")}
            </Link>
            <Link href="/purchases/new" className={buttonVariants()}>
              <Plus aria-hidden="true" /> {t("purchases.list.shop")}
            </Link>
          </>
        }
      />
      <Suspense fallback={<ListSkeleton label={t("purchases.list.loading")} />}>
        <PurchasesList searchParams={searchParams} />
      </Suspense>
    </>
  );
}
