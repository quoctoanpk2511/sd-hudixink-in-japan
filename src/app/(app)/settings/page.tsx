import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { SettingsContent, SettingsSkeleton } from "./_components/settings-content";

export const metadata: Metadata = { title: "Cài đặt" };

export default function Page() {
  return (
    <>
      <PageHeader
        title="Cài đặt"
        titleJa="設定"
        description="Tỷ giá và các giá trị mặc định của hệ thống. Mọi thay đổi đều lưu lại ai sửa, lúc nào, giá trị cũ và mới."
      />
      <Suspense fallback={<SettingsSkeleton />}>
        <SettingsContent />
      </Suspense>
    </>
  );
}
