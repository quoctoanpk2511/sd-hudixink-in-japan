import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { ListPageSkeleton } from "@/components/layout/page-skeletons";
import { buttonVariants } from "@/components/ui/button";
import { getT } from "@/i18n/server";
import { ShoppingListContent } from "../_components/shopping-list-content";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("purchases.list.requisition") };
}

export default async function Page() {
  const t = await getT();
  return (
    <>
      <PageHeader
        title={t("purchases.list.requisition")}
        titleJa="買い物リスト"
        description={t("purchases.shopping.description")}
        actions={
          <Link href="/purchases" className={buttonVariants({ variant: "outline" })}>
            <ArrowLeft aria-hidden="true" /> {t("nav.purchases")}
          </Link>
        }
      />
      <Suspense fallback={<ListPageSkeleton filters={false} actions={false} />}>
        <ShoppingListContent />
      </Suspense>
    </>
  );
}
