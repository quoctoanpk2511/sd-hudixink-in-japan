import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { AdminTabs } from "../_components/admin-tabs";
import { RolesContent, RolesSkeleton } from "./_components/roles-content";

export const metadata: Metadata = { title: "Vai trò & quyền" };

export default function Page() {
  return (
    <>
      <PageHeader
        title="Vai trò & quyền"
        titleJa="権限"
        description="Quyết định vai trò nào được làm gì. Phân quyền theo quyền, không theo tên vai trò."
      />
      <AdminTabs active="roles" />
      <Suspense fallback={<RolesSkeleton />}>
        <RolesContent />
      </Suspense>
    </>
  );
}
