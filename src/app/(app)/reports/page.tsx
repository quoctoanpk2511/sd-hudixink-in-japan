import type { Metadata } from "next";
import { Suspense } from "react";
import { AccessDenied } from "@/components/layout/access-denied";
import { PageHeader } from "@/components/layout/page-header";
import { getSessionUser } from "@/components/layout/session";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs } from "@/components/ui/tabs";
import { getT } from "@/i18n/server";
import { can } from "@/lib/auth";
import { BatchesTab } from "./_components/batches-tab";
import { CustomersTab } from "./_components/customers-tab";
import { MonthsTab } from "./_components/months-tab";
import { ProductsTab } from "./_components/products-tab";
import { QualityTab } from "./_components/quality-tab";
import { QuotesTab } from "./_components/quotes-tab";
import { VarianceTab } from "./_components/variance-tab";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("nav.reports") };
}

const TAB_VALUES = ["batches", "customers", "products", "months", "variance", "quality", "quotes"] as const;

function TabSkeleton() {
  return (
    <Card aria-busy="true">
      <CardHeader>
        <Skeleton className="h-5 w-48" />
      </CardHeader>
      <CardContent className="space-y-3">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-10 w-full" />
        ))}
      </CardContent>
    </Card>
  );
}

async function ReportsBody({ searchParams }: { searchParams: Promise<{ tab?: string | string[]; group?: string | string[] }> }) {
  const [sp, user, t] = await Promise.all([searchParams, getSessionUser(), getT()]);
  if (!can(user, "report.revenue")) return <AccessDenied />;

  const requested = Array.isArray(sp.tab) ? sp.tab[0] : sp.tab;
  const active = TAB_VALUES.find((v) => v === requested) ?? "batches";
  const tabs = TAB_VALUES.map((v) => ({ value: v, label: t(`reports.tab.${v}`) }));
  const canViewPrice = can(user, "finance.view_price");
  const canViewCost = can(user, "finance.view_cost");
  const canViewProfit = can(user, "finance.view_profit");

  return (
    <>
      <Tabs items={tabs} active={active} basePath="/reports" label={t("reports.tabsLabel")} className="mb-6" />
      <Suspense key={`${active}:${sp.group ?? ""}`} fallback={<TabSkeleton />}>
        {active === "batches" ? (
          <BatchesTab canViewCost={canViewCost} canViewProfit={canViewProfit} />
        ) : active === "customers" ? (
          <CustomersTab canReadPayments={can(user, "payment.read")} canViewPrice={canViewPrice} />
        ) : active === "products" ? (
          <ProductsTab group={Array.isArray(sp.group) ? sp.group[0] : sp.group} canViewPrice={canViewPrice} canViewProfit={canViewProfit} />
        ) : active === "months" ? (
          <MonthsTab canViewPrice={canViewPrice} canViewProfit={canViewProfit} />
        ) : active === "variance" ? (
          <VarianceTab allowed={canViewPrice && canViewCost && canViewProfit} />
        ) : active === "quality" ? (
          <QualityTab canViewCost={canViewCost} />
        ) : (
          <QuotesTab />
        )}
      </Suspense>
    </>
  );
}

export default async function Page({ searchParams }: { searchParams: Promise<{ tab?: string | string[]; group?: string | string[] }> }) {
  const t = await getT();
  return (
    <>
      <PageHeader
        title={t("nav.reports")}
        titleJa="報告"
        description={t("reports.description")}
      />
      <Suspense fallback={<TabSkeleton />}>
        <ReportsBody searchParams={searchParams} />
      </Suspense>
    </>
  );
}
