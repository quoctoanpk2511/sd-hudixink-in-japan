import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { AccessDenied } from "@/components/layout/access-denied";
import { PageHeader } from "@/components/layout/page-header";
import { getSessionUser } from "@/components/layout/session";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { getT } from "@/i18n/server";
import { can } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { DeleteRecordDialog } from "../../products/_components/delete-record-dialog";
import { DetailSkeleton } from "../../products/_components/skeletons";
import { isUuid } from "../../products/_lib/form-data";
import { getNavItem } from "../../products/_lib/nav-item";
import { deleteCarrierAction, saveCarrierAction } from "../actions";
import { CarrierForm } from "../_components/carrier-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("masterData.carrier.detail.title") };
}

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<DetailSkeleton cards={1} />}>
      <CarrierDetail params={params} />
    </Suspense>
  );
}

async function CarrierDetail({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, user, t] = await Promise.all([params, getSessionUser(), getT()]);
  if (!can(user, "carrier.write")) return <AccessDenied />;
  if (!isUuid(id)) notFound();
  const supabase = await createClient();
  const [carrierRes, setting] = await Promise.all([
    supabase
      .from("carriers")
      .select("id, code, name, contact, rate_per_kg, rate_currency, weight_basis, volumetric_divisor, min_fee, lead_time_days, tracking_url_tpl, note, is_active")
      .eq("id", id)
      .maybeSingle(),
    supabase.from("app_settings").select("value").eq("key", "default_carrier_id").maybeSingle(),
  ]);
  const c = carrierRes.data;
  if (!c) notFound();
  const isDefault = setting.data?.value === c.id;
  const nav = getNavItem("/carriers");

  return (
    <>
      <PageHeader
        title={c.name}
        titleJa={nav.labelJa}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <span className="tabular-nums">{c.code}</span>
            <Badge variant={c.is_active ? "matcha" : "neutral"}>
              {c.is_active ? t("masterData.shared.inUse") : t("masterData.shared.notInUse")}
            </Badge>
            {isDefault ? <Badge variant="shu">{t("masterData.shared.default")}</Badge> : null}
          </span>
        }
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <Link href="/carriers" className="inline-flex min-h-11 items-center gap-1.5 text-sm text-ink-muted hover:text-ink">
              <ArrowLeft aria-hidden="true" className="size-4" />
              {t("masterData.shared.backToList")}
            </Link>
            {can(user, "carrier.delete") ? (
              <DeleteRecordDialog
                id={c.id}
                action={deleteCarrierAction}
                title={t("masterData.carrier.delete.title", { name: c.name })}
                warning={t("masterData.carrier.delete.warning", { name: c.name })}
              />
            ) : null}
          </div>
        }
      />
      <Card>
        <CardContent className="pt-5">
          <CarrierForm
            action={saveCarrierAction}
            carrier={{
              id: c.id,
              name: c.name,
              contact: c.contact,
              ratePerKg: c.rate_per_kg,
              rateCurrency: c.rate_currency,
              weightBasis: c.weight_basis,
              volumetricDivisor: c.volumetric_divisor,
              minFee: c.min_fee,
              leadTimeDays: c.lead_time_days,
              trackingUrlTpl: c.tracking_url_tpl,
              note: c.note,
              isActive: c.is_active,
            }}
          />
        </CardContent>
      </Card>
    </>
  );
}
