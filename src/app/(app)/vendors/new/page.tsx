import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { AccessDenied } from "@/components/layout/access-denied";
import { PageHeader } from "@/components/layout/page-header";
import { getSessionUser } from "@/components/layout/session";
import { Card, CardContent } from "@/components/ui/card";
import { can } from "@/lib/auth";
import { DetailSkeleton } from "../../products/_components/skeletons";
import { getNavItem } from "../../products/_lib/nav-item";
import { saveVendorAction } from "../actions";
import { VendorForm } from "../_components/vendor-form";

export const metadata: Metadata = { title: "Thêm người bán" };

export default function Page() {
  return (
    <Suspense fallback={<DetailSkeleton cards={1} />}>
      <NewVendor />
    </Suspense>
  );
}

async function NewVendor() {
  const user = await getSessionUser();
  if (!can(user, "vendor.write")) return <AccessDenied />;
  const nav = getNavItem("/vendors");
  return (
    <>
      <PageHeader
        title="Thêm người bán"
        titleJa={nav.labelJa}
        description="Mã người bán (V-001…) do hệ thống tự cấp."
        actions={
          <Link href="/vendors" className="inline-flex min-h-11 items-center gap-1.5 text-sm text-ink-muted hover:text-ink">
            <ArrowLeft aria-hidden="true" className="size-4" />
            Danh sách
          </Link>
        }
      />
      <Card>
        <CardContent className="pt-5">
          <VendorForm action={saveVendorAction} />
        </CardContent>
      </Card>
    </>
  );
}
