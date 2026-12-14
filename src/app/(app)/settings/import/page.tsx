import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronLeft } from "lucide-react";
import { AccessDenied } from "@/components/layout/access-denied";
import { PageHeader } from "@/components/layout/page-header";
import { getSessionUser } from "@/components/layout/session";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { getT } from "@/i18n/server";
import { can } from "@/lib/auth";
import { ImportWizard } from "./_components/import-wizard";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("settings.import.title") };
}

async function ImportContent() {
  const user = await getSessionUser();
  const canProduct = can(user, "product.write");
  const canOrder = can(user, "order.create") && can(user, "customer.write");
  // File mẫu còn có sheet khách hàng / nhà cung cấp: chỉ cần một trong các quyền nhập.
  const canMaster = can(user, "customer.write") || can(user, "vendor.write");
  if (!canProduct && !canOrder && !canMaster) return <AccessDenied />;
  return <ImportWizard canTemplate={canProduct || canOrder || canMaster} canOrder={canOrder} />;
}

function ImportSkeleton() {
  return (
    <Card aria-hidden="true">
      <CardHeader>
        <Skeleton className="h-5 w-56" />
      </CardHeader>
      <CardContent className="space-y-3">
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-11 w-full" />
      </CardContent>
    </Card>
  );
}

export default async function Page() {
  const t = await getT();
  return (
    <>
      <PageHeader
        title={t("settings.import.title")}
        titleJa="取込"
        description={t("settings.import.description")}
        actions={
          <Link
            href="/settings?tab=data"
            className="inline-flex min-h-11 items-center gap-1 rounded-md px-2 text-sm text-ink-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <ChevronLeft aria-hidden="true" className="size-4" />
            {t("settings.import.back")}
          </Link>
        }
      />
      <Suspense fallback={<ImportSkeleton />}>
        <ImportContent />
      </Suspense>
    </>
  );
}
