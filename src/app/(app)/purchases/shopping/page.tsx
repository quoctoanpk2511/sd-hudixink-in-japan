import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { ListPageSkeleton } from "@/components/layout/page-skeletons";
import { buttonVariants } from "@/components/ui/button";
import { ShoppingListContent } from "../_components/shopping-list-content";

export const metadata: Metadata = { title: "Danh sách đi mua" };

export default function Page() {
  return (
    <>
      <PageHeader
        title="Danh sách đi mua"
        titleJa="買い物リスト"
        description="Các món đã chốt, gom theo cửa hàng từng mua: đến cửa hàng nào thì mua những gì."
        actions={
          <Link href="/purchases" className={buttonVariants({ variant: "outline" })}>
            <ArrowLeft aria-hidden="true" /> Phiếu mua
          </Link>
        }
      />
      <Suspense fallback={<ListPageSkeleton filters={false} actions={false} />}>
        <ShoppingListContent />
      </Suspense>
    </>
  );
}
