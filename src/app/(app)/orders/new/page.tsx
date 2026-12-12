import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { AccessDenied } from "@/components/layout/access-denied";
import { getSessionUser } from "@/components/layout/session";
import { getT } from "@/i18n/server";
import { can } from "@/lib/auth";
import { loadOwners } from "@/lib/owners";
import { createClient } from "@/lib/supabase/server";
import { CreateOrderForm } from "../_components/create-order-form";
import { FormSkeleton } from "../_components/skeletons";
import { todayISO } from "../_lib/order-logic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("orders.create.metaTitle") };
}

async function Content() {
  const user = await getSessionUser();
  if (!can(user, "order.create")) return <AccessDenied />;
  const supabase = await createClient();
  const [{ data }, owners] = await Promise.all([
    supabase.from("app_settings").select("value").eq("key", "default_deposit_pct").maybeSingle(),
    loadOwners(),
  ]);
  const pct = Number(data?.value ?? 0);
  return (
    <CreateOrderForm
      today={todayISO()}
      defaultDepositPct={Number.isFinite(pct) ? pct : 0}
      owners={owners}
      currentUserId={user.id}
    />
  );
}

export default async function Page() {
  const t = await getT();
  return (
    <>
      <Link
        href="/orders"
        className="-mt-2 mb-3 inline-flex min-h-11 items-center gap-1.5 text-sm text-ink-muted hover:text-ink"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        {t("orders.backToList")}
      </Link>
      <PageHeader title={t("orders.create.title")} titleJa="新規注文" description={t("orders.create.description")} />
      <Suspense fallback={<FormSkeleton />}>
        <Content />
      </Suspense>
    </>
  );
}
