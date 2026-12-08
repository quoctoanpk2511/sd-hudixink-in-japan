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
import { can } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { DetailSkeleton } from "../../products/_components/skeletons";
import { isUuid } from "../../products/_lib/form-data";
import { getNavItem } from "../../products/_lib/nav-item";
import { saveVendorAction } from "../actions";
import { VendorForm } from "../_components/vendor-form";

export const metadata: Metadata = { title: "Chi tiết người bán" };

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<DetailSkeleton cards={1} />}>
      <VendorDetail params={params} />
    </Suspense>
  );
}

async function VendorDetail({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, user] = await Promise.all([params, getSessionUser()]);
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
            <Badge variant={v.is_active ? "matcha" : "neutral"}>{v.is_active ? "Đang dùng" : "Ngừng dùng"}</Badge>
          </span>
        }
        actions={
          <Link href="/vendors" className="inline-flex min-h-11 items-center gap-1.5 text-sm text-ink-muted hover:text-ink">
            <ArrowLeft aria-hidden="true" className="size-4" />
            Danh sách
          </Link>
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
