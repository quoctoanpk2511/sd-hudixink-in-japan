import type { Metadata } from "next";
import { Suspense } from "react";
import { AccessDenied } from "@/components/layout/access-denied";
import { PageHeader } from "@/components/layout/page-header";
import { getSessionUser } from "@/components/layout/session";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs } from "@/components/ui/tabs";
import { can } from "@/lib/auth";
import { BatchesTab } from "./_components/batches-tab";
import { CustomersTab } from "./_components/customers-tab";
import { QualityTab } from "./_components/quality-tab";
import { QuotesTab } from "./_components/quotes-tab";

export const metadata: Metadata = { title: "Báo cáo" };

const TABS = [
  { value: "batches", label: "Theo đợt" },
  { value: "customers", label: "Theo khách" },
  { value: "quality", label: "Chất lượng dữ liệu" },
  { value: "quotes", label: "Chờ báo giá" },
];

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

async function ReportsBody({ searchParams }: { searchParams: Promise<{ tab?: string | string[] }> }) {
  const [sp, user] = await Promise.all([searchParams, getSessionUser()]);
  if (!can(user, "report.revenue")) return <AccessDenied />;

  const requested = Array.isArray(sp.tab) ? sp.tab[0] : sp.tab;
  const active = TABS.find((t) => t.value === requested)?.value ?? "batches";
  const canViewCost = can(user, "finance.view_cost");
  const canViewProfit = can(user, "finance.view_profit");

  return (
    <>
      <Tabs items={TABS} active={active} basePath="/reports" label="Các loại báo cáo" className="mb-6" />
      <Suspense key={active} fallback={<TabSkeleton />}>
        {active === "batches" ? (
          <BatchesTab canViewCost={canViewCost} canViewProfit={canViewProfit} />
        ) : active === "customers" ? (
          <CustomersTab canReadPayments={can(user, "payment.read")} canViewPrice={can(user, "finance.view_price")} />
        ) : active === "quality" ? (
          <QualityTab canViewCost={canViewCost} />
        ) : (
          <QuotesTab />
        )}
      </Suspense>
    </>
  );
}

export default function Page({ searchParams }: { searchParams: Promise<{ tab?: string | string[] }> }) {
  return (
    <>
      <PageHeader
        title="Báo cáo"
        titleJa="報告"
        description="Doanh thu, lợi nhuận theo đợt và khách; kiểm tra dữ liệu còn thiếu."
      />
      <Suspense fallback={<TabSkeleton />}>
        <ReportsBody searchParams={searchParams} />
      </Suspense>
    </>
  );
}
