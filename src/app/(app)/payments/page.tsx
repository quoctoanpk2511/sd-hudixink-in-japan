import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Plus } from "lucide-react";
import { getT } from "@/i18n/server";
import { can } from "@/lib/auth";
import { BALANCE_RULE } from "@/lib/permissions";
import { getSessionUser } from "@/components/layout/session";
import { AccessDenied } from "@/components/layout/access-denied";
import { PageHeader } from "@/components/layout/page-header";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs } from "@/components/ui/tabs";
import { PaymentsContent } from "./_components/payments-content";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("nav.payments") };
}

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function ListSkeleton() {
  return (
    <Card aria-hidden="true">
      <CardHeader>
        <Skeleton className="h-5 w-40" />
      </CardHeader>
      <CardContent className="space-y-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-10 w-full" />
        ))}
      </CardContent>
    </Card>
  );
}

async function NewButton() {
  const [user, t] = await Promise.all([getSessionUser(), getT()]);
  if (!can(user, "payment.write")) return null;
  return (
    <Link href="/payments/new" className={buttonVariants()}>
      <Plus aria-hidden="true" className="size-4" />
      {t("payments.action.record")}
    </Link>
  );
}

async function Body({ searchParams }: { searchParams: SearchParams }) {
  const [user, sp, t] = await Promise.all([getSessionUser(), searchParams, getT()]);
  if (!can(user, "payment.read")) return <AccessDenied />;
  const first = (k: string) => {
    const v = sp[k];
    return Array.isArray(v) ? v[0] : v;
  };
  // Công nợ và chờ cọc tính từ giá bán: chỉ hiện khi có cả finance.view_price.
  const canBalance = can(user, BALANCE_RULE);
  const allowed = canBalance ? ["list", "balance", "deposit"] : ["list"];
  const tab = allowed.includes(first("tab") ?? "") ? (first("tab") as string) : "list";
  const params = { tab, customer: first("customer"), kind: first("kind"), page: first("page") };

  return (
    <div className="space-y-6">
      <Tabs
        basePath="/payments"
        active={tab}
        label={t("payments.tabs.label")}
        items={[
          { value: "list", label: t("payments.tabs.list") },
          ...(canBalance
            ? [
                { value: "balance", label: t("nav.receivables") },
                { value: "deposit", label: t("payments.tabs.deposit") },
              ]
            : []),
        ]}
      />
      <Suspense key={JSON.stringify(params)} fallback={<ListSkeleton />}>
        <PaymentsContent
          tab={tab as "list" | "balance" | "deposit"}
          customerId={params.customer}
          kind={params.kind}
          page={params.page}
          canWrite={can(user, "payment.write")}
        />
      </Suspense>
    </div>
  );
}

export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const t = await getT();
  return (
    <>
      <PageHeader
        title={t("nav.payments")}
        titleJa="入金"
        description={t("payments.list.description")}
        actions={
          <Suspense fallback={null}>
            <NewButton />
          </Suspense>
        }
      />
      <Suspense
        fallback={
          <div className="space-y-6" aria-hidden="true">
            <Skeleton className="h-11 w-full max-w-sm" />
            <ListSkeleton />
          </div>
        }
      >
        <Body searchParams={searchParams} />
      </Suspense>
    </>
  );
}

