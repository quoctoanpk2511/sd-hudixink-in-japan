import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { AccessDenied } from "@/components/layout/access-denied";
import { getSessionUser } from "@/components/layout/session";
import { getT } from "@/i18n/server";
import { can } from "@/lib/auth";
import { recordCurrency } from "@/lib/cost-currency";
import { getCostCurrency } from "@/lib/settings";
import { notFound, redirect } from "next/navigation";
import { loadOwners, loadProfileNames } from "@/lib/owners";
import { FormSkeleton } from "../../../orders/_components/skeletons";
import { QuotationForm } from "../../_components/quotation-form";
import { EDIT_RULE, loadQuotation } from "../../_lib/load-quotation";
import { quotationActions } from "../../_lib/quotation";
import { lineDisplayName } from "../../_lib/quote-logic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("quotes.qt.editTitle") };
}

async function Content({ params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!can(user, EDIT_RULE)) return <AccessDenied />;
  const { id } = await params;
  const loaded = await loadQuotation(id);
  if (!loaded) notFound();
  const { quotation: q, items } = loaded;
  if (!quotationActions(q.status).edit) redirect(`/quotes/${id}`);
  const [owners, names, currency] = await Promise.all([loadOwners(), loadProfileNames([q.owner_id]), getCostCurrency()]);
  return (
    <QuotationForm
      owners={owners}
      showCost
      currency={currency}
      initial={{
        id: q.id,
        customer: q.customers,
        ownerId: q.owner_id,
        ownerName: q.owner_id ? names.get(q.owner_id) : null,
        quoteDate: q.quote_date,
        validUntil: q.valid_until ?? "",
        channel: q.channel,
        depositPct: q.deposit_pct,
        note: q.note ?? "",
        rows: items.map((i) => ({
          text: i.requested_text ?? "",
          picked: i.variant_id
            ? {
                variantId: i.variant_id,
                title: lineDisplayName(i.product_name, i.variant_label, i.requested_text ?? ""),
                sub: i.variant_sku ?? undefined,
              }
            : null,
          qty: String(i.qty ?? 1),
          // Giá vốn nhập bằng tiền tệ khác với chế độ hiện hành thì bỏ trống để nhập lại, tránh hiểu nhầm đơn vị.
          cost:
            i.est_unit_cost_jpy == null || recordCurrency(i.cost_currency, currency) !== currency
              ? ""
              : String(i.est_unit_cost_jpy),
          price: i.unit_price_vnd == null ? "" : String(i.unit_price_vnd),
          note: i.note ?? "",
        })),
      }}
    />
  );
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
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
      <PageHeader title={t("quotes.qt.editTitle")} titleJa="見積" />
      <Suspense fallback={<FormSkeleton />}>
        <Content params={params} />
      </Suspense>
    </>
  );
}
