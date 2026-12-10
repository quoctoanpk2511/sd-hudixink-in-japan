import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getT } from "@/i18n/server";
import { PurchaseDetail } from "../_components/purchase-detail";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("purchases.detail.metaTitle") };
}

function DetailSkeleton({ label }: { label: string }) {
  return (
    <div className="space-y-6" aria-busy="true" aria-label={label}>
      <Skeleton className="h-28 w-full" />
      <Skeleton className="h-64 w-full" />
    </div>
  );
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const t = await getT();
  return (
    <>
      <PageHeader
        title={t("term.purchaseOrder")}
        titleJa="仕入"
        actions={
          <Link href="/purchases" className={buttonVariants({ variant: "outline" })}>
            <ArrowLeft aria-hidden="true" /> {t("purchases.detail.back")}
          </Link>
        }
      />
      <Suspense fallback={<DetailSkeleton label={t("purchases.detail.loading")} />}>
        <PurchaseDetail params={params} />
      </Suspense>
    </>
  );
}
