import type { Metadata } from "next";
import { Suspense } from "react";
import { getT } from "@/i18n/server";
import { can } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/components/layout/session";
import { AccessDenied } from "@/components/layout/access-denied";
import { PageHeader } from "@/components/layout/page-header";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { PaymentForm } from "../_components/payment-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("payments.new.title") };
}

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function FormSkeleton() {
  return (
    <div className="space-y-6" aria-hidden="true">
      {[0, 1].map((i) => (
        <Card key={i}>
          <CardHeader>
            <Skeleton className="h-5 w-48" />
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {Array.from({ length: 4 }).map((_, j) => (
              <Skeleton key={j} className="h-11 w-full" />
            ))}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

async function Body({ searchParams }: { searchParams: SearchParams }) {
  const [user, sp, t] = await Promise.all([getSessionUser(), searchParams, getT()]);
  if (!can(user, "payment.write")) return <AccessDenied />;
  const first = (k: string) => {
    const v = sp[k];
    return (Array.isArray(v) ? v[0] : v) ?? "";
  };

  const supabase = await createClient();
  const [customersRes, ordersRes] = await Promise.all([
    supabase.from("v_customer_balance").select("customer_id, code, name").order("name"),
    supabase
      .from("v_sales_order_summary")
      .select("id, so_number, customer_id, order_date, quoted_total_vnd, deposit_required_vnd, deposit_received_vnd")
      .eq("status", "OPEN")
      .order("order_date", { ascending: true })
      .limit(1000),
  ]);
  if (customersRes.error || ordersRes.error) {
    return <Alert variant="error">{t("payments.error.loadFormData")}</Alert>;
  }

  const customers = (customersRes.data ?? []).map((c) => ({ id: c.customer_id, code: c.code, name: c.name }));
  const orders = (ordersRes.data ?? []).map((o) => ({
    id: o.id,
    customerId: o.customer_id,
    soNumber: o.so_number,
    orderDate: o.order_date,
    // Giá bán bị ẩn khi thiếu finance.view_price: giữ null để hiện "—", không đổi thành 0.
    quotedTotalVnd: o.quoted_total_vnd,
    depositRequiredVnd: o.deposit_required_vnd,
    depositReceivedVnd: o.deposit_received_vnd ?? 0,
  }));

  // ?order=<id> có thể kèm hoặc không kèm ?customer=<id>.
  const orderParam = first("order");
  const preOrder = orders.find((o) => o.id === orderParam);
  const customerParam = first("customer");
  const customerId =
    preOrder?.customerId ?? (customers.some((c) => c.id === customerParam) ? customerParam : "");
  const orderId = preOrder && preOrder.customerId === customerId ? preOrder.id : "";

  return (
    <PaymentForm
      key={`${customerId}:${orderId}`}
      customers={customers}
      orders={orders}
      initialCustomerId={customerId}
      initialOrderId={orderId}
    />
  );
}

export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const t = await getT();
  return (
    <>
      <PageHeader
        title={t("payments.new.title")}
        titleJa="入金"
        description={t("payments.new.description")}
      />
      <Suspense fallback={<FormSkeleton />}>
        <Body searchParams={searchParams} />
      </Suspense>
    </>
  );
}
