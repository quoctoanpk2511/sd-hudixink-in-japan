import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { AdminTabs } from "../_components/admin-tabs";
import { UsersContent, UsersSkeleton } from "./_components/users-content";

export const metadata: Metadata = { title: "Người dùng" };

export default function Page() {
  return (
    <>
      <PageHeader
        title="Người dùng"
        titleJa="利用者"
        description="Tạo, khoá tài khoản và gán vai trò. Hệ thống luôn giữ ít nhất một Super Admin đang hoạt động."
      />
      <AdminTabs active="users" />
      <Suspense fallback={<UsersSkeleton />}>
        <UsersContent />
      </Suspense>
    </>
  );
}
