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
import { deleteVendorAction, saveVendorAction } from "../actions";
import { VendorForm } from "../_components/vendor-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("masterData.vendor.detail.title") };
}

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<DetailSkeleton cards={1} />}>
      <VendorDetail params={params} />
    </Suspense>
  );
}

async function VendorDetail({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, user, t] = await Promise.all([params, getSessionUser(), getT()]);
  if (!can(user, "vendor.write")) return <AccessDenied />;
  if (!isUuid(id)) notFound();
  const supabase = await createClient();
  const { data: v } = await supabase
    .from("vendors")
    .select("id, code, name, type, url, address, tax_free, note, is_active")
    .eq("id", id)
    .maybeSingle();
  if (!v) notFound();
  const nav = getNavItem("/vendors");

  return (
    <>
      <PageHeader
        title={v.name}
        titleJa={nav.labelJa}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <span className="tabular-nums">{v.code}</span>
            <Badge variant={v.is_active ? "matcha" : "neutral"}>
              {v.is_active ? t("masterData.shared.inUse") : t("masterData.shared.notInUse")}
            </Badge>
          </span>
        }
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <Link href="/vendors" className="inline-flex min-h-11 items-center gap-1.5 text-sm text-ink-muted hover:text-ink">
              <ArrowLeft aria-hidden="true" className="size-4" />
              {t("masterData.shared.backToList")}
            </Link>
            {can(user, "vendor.delete") ? (
              <DeleteRecordDialog
                id={v.id}
                action={deleteVendorAction}
                title={t("masterData.vendor.delete.title", { name: v.name })}
                warning={t("masterData.vendor.delete.warning", { name: v.name })}
              />
            ) : null}
          </div>
        }
      />
      <Card>
        <CardContent className="pt-5">
          <VendorForm
            action={saveVendorAction}
            vendor={{
              id: v.id,
              name: v.name,
              type: v.type,
              url: v.url,
              address: v.address,
              taxFree: v.tax_free,
              note: v.note,
              isActive: v.is_active,
            }}
          />
        </CardContent>
      </Card>
    </>
  );
}
