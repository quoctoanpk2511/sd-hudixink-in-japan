import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { AccessDenied } from "@/components/layout/access-denied";
import { getSessionUser } from "@/components/layout/session";
import { can } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { CreateOrderForm } from "../_components/create-order-form";
import { FormSkeleton } from "../_components/skeletons";
import { todayISO } from "../_lib/order-logic";

export const metadata: Metadata = { title: "Tạo đơn hàng" };

async function Content() {
  const user = await getSessionUser();
  if (!can(user, "order.create")) return <AccessDenied />;
  const supabase = await createClient();
  const { data } = await supabase.from("app_settings").select("value").eq("key", "default_deposit_pct").maybeSingle();
  const pct = Number(data?.value ?? 0);
  return <CreateOrderForm today={todayISO()} defaultDepositPct={Number.isFinite(pct) ? pct : 0} />;
}

export default function Page() {
  return (
    <>
      <Link
        href="/orders"
        className="-mt-2 mb-3 inline-flex min-h-11 items-center gap-1.5 text-sm text-ink-muted hover:text-ink"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        Danh sách đơn
      </Link>
      <PageHeader title="Tạo đơn" titleJa="新規注文" description="Chọn khách, gõ lời khách đặt rồi khớp sản phẩm. Đơn chưa cần giá." />
      <Suspense fallback={<FormSkeleton />}>
        <Content />
      </Suspense>
    </>
  );
}
