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
import { getCostCurrency } from "@/lib/settings";
import { createClient } from "@/lib/supabase/server";
import { FormSkeleton } from "../../orders/_components/skeletons";
import { todayISO } from "../../orders/_lib/order-logic";
import { QuotationForm } from "../_components/quotation-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("quotes.qt.createTitle") };
}

async function Content() {
  const user = await getSessionUser();
  if (!can(user, { allOf: ["quote.write", "order.read"] })) return <AccessDenied />;
  const supabase = await createClient();
  const [{ data }, owners, currency] = await Promise.all([
    supabase.from("app_settings").select("value").eq("key", "default_deposit_pct").maybeSingle(),
    loadOwners(),
    getCostCurrency(),
  ]);
  const pct = Number(data?.value ?? 0);
  return (
    <QuotationForm
      owners={owners}
      showCost={can(user, "finance.view_cost")}
      currency={currency}
      initial={{
        id: null,
        customer: null,
        ownerId: user.id,
        quoteDate: todayISO(),
        validUntil: "",
        channel: "zalo",
        depositPct: Number.isFinite(pct) ? pct : 0,
        note: "",
        rows: [],
      }}
    />
  );
}

export default async function Page() {
  const t = await getT();
  return (
    <>
      <Link
        href="/quotes"
        className="-mt-2 mb-3 inline-flex min-h-11 items-center gap-1.5 text-sm text-ink-muted hover:text-ink"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        {t("quotes.qt.backToList")}
      </Link>
      <PageHeader title={t("quotes.qt.createTitle")} titleJa="新規見積" />
      <Suspense fallback={<FormSkeleton />}>
        <Content />
      </Suspense>
    </>
  );
}
