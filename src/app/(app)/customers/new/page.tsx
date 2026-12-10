import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { AccessDenied } from "@/components/layout/access-denied";
import { PageHeader } from "@/components/layout/page-header";
import { getSessionUser } from "@/components/layout/session";
import { Card, CardContent } from "@/components/ui/card";
import { getT } from "@/i18n/server";
import { can } from "@/lib/auth";
import { DetailSkeleton } from "../../products/_components/skeletons";
import { getNavItem } from "../../products/_lib/nav-item";
import { saveCustomerAction } from "../actions";
import { CustomerForm } from "../_components/customer-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("masterData.customer.new.title") };
}

export default function Page() {
  return (
    <Suspense fallback={<DetailSkeleton cards={1} />}>
      <NewCustomer />
    </Suspense>
  );
}

async function NewCustomer() {
  const [user, t] = await Promise.all([getSessionUser(), getT()]);
  if (!can(user, "customer.write")) return <AccessDenied />;
  const nav = getNavItem("/customers");
  return (
    <>
      <PageHeader
        title={t("masterData.customer.new.title")}
        titleJa={nav.labelJa}
        description={t("masterData.customer.new.description")}
        actions={
          <Link href="/customers" className="inline-flex min-h-11 items-center gap-1.5 text-sm text-ink-muted hover:text-ink">
            <ArrowLeft aria-hidden="true" className="size-4" />
            {t("masterData.shared.backToList")}
          </Link>
        }
      />
      <Card>
        <CardContent className="pt-5">
          <CustomerForm action={saveCustomerAction} />
        </CardContent>
      </Card>
    </>
  );
}
