import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export function AccessDenied() {
  return (
    <Card>
      <EmptyState
        icon={ShieldAlert}
        title="Không có quyền truy cập"
        description="Tài khoản của bạn chưa được cấp quyền xem mục này. Nếu cần, hãy liên hệ Super Admin để được cấp quyền."
        action={
          <Link href="/" className={buttonVariants({ variant: "outline" })}>
            Về trang tổng quan
          </Link>
        }
      />
    </Card>
  );
}
