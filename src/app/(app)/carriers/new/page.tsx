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
import { saveCarrierAction } from "../actions";
import { CarrierForm } from "../_components/carrier-form";

export const metadata: Metadata = { title: "Thêm đơn vị vận chuyển" };

export default function Page() {
  return (
    <Suspense fallback={<DetailSkeleton cards={1} />}>
      <NewCarrier />
    </Suspense>
  );
}

async function NewCarrier() {
  const user = await getSessionUser();
  if (!can(user, "carrier.write")) return <AccessDenied />;
  const nav = getNavItem("/carriers");
  return (
    <>
      <PageHeader
        title="Thêm đơn vị vận chuyển"
        titleJa={nav.labelJa}
        description="Mã (CR-001…) do hệ thống tự cấp. Cấu hình này được sao vào mỗi đợt hàng khi tạo đợt."
        actions={
          <Link href="/carriers" className="inline-flex min-h-11 items-center gap-1.5 text-sm text-ink-muted hover:text-ink">
            <ArrowLeft aria-hidden="true" className="size-4" />
            Danh sách
          </Link>
        }
      />
      <Card>
        <CardContent className="pt-5">
          <CarrierForm action={saveCarrierAction} />
        </CardContent>
      </Card>
    </>
  );
}
