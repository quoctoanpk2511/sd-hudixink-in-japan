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
import { saveCustomerAction } from "../actions";
import { CustomerForm } from "../_components/customer-form";

export const metadata: Metadata = { title: "Thêm khách hàng" };

export default function Page() {
  return (
    <Suspense fallback={<DetailSkeleton cards={1} />}>
      <NewCustomer />
    </Suspense>
  );
}

async function NewCustomer() {
  const user = await getSessionUser();
  if (!can(user, "customer.write")) return <AccessDenied />;
  const nav = getNavItem("/customers");
  return (
    <>
      <PageHeader
        title="Thêm khách hàng"
        titleJa={nav.labelJa}
        description="Mã khách (C-0001…) do hệ thống tự cấp. Địa chỉ giao hàng thêm ở trang chi tiết sau khi tạo."
        actions={
          <Link href="/customers" className="inline-flex min-h-11 items-center gap-1.5 text-sm text-ink-muted hover:text-ink">
            <ArrowLeft aria-hidden="true" className="size-4" />
            Danh sách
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
