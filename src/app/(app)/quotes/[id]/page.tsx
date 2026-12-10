import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { AccessDenied } from "@/components/layout/access-denied";
import { getSessionUser } from "@/components/layout/session";
import { getT } from "@/i18n/server";
import { can } from "@/lib/auth";
import { DetailSkeleton } from "../../orders/_components/skeletons";
import { QuotationDetail } from "../_components/quotation-detail";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("quotes.qt.detailTitle") };
}

async function Content({ params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!can(user, "order.read")) return <AccessDenied />;
  return <QuotationDetail user={user} id={(await params).id} />;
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
      <PageHeader title={t("quotes.qt.detailTitle")} titleJa="見積" />
      <Suspense fallback={<DetailSkeleton />}>
        <Content params={params} />
      </Suspense>
    </>
  );
}
