import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Plus } from "lucide-react";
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

export const metadata: Metadata = { title: "Thanh toán" };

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
  const user = await getSessionUser();
  if (!can(user, "payment.write")) return null;
  return (
    <Link href="/payments/new" className={buttonVariants()}>
      <Plus aria-hidden="true" className="size-4" />
      Ghi nhận thanh toán
    </Link>
  );
}

async function Body({ searchParams }: { searchParams: SearchParams }) {
  const [user, sp] = await Promise.all([getSessionUser(), searchParams]);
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
        label="Mục thanh toán"
        items={[
          { value: "list", label: "Thanh toán" },
          ...(canBalance
            ? [
                { value: "balance", label: "Công nợ" },
                { value: "deposit", label: "Chờ cọc" },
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

export default function Page({ searchParams }: { searchParams: SearchParams }) {
  return (
    <>
      <PageHeader
        title="Thanh toán"
        titleJa="入金"
        description="Ghi nhận cọc, thanh toán, hoàn tiền và theo dõi công nợ phải thu theo khách."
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

