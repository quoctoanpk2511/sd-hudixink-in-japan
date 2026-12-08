import type { Metadata } from "next";
import { ModulePage } from "@/components/layout/module-page";

export const metadata: Metadata = { title: "Cài đặt" };

export default function Page() {
  return (
    <ModulePage
      href="/settings"
      description="Tỷ giá và các giá trị mặc định của hệ thống."
      bullets={[
        "Tỷ giá JPY → VND hiện hành (mặc định 170) kèm lịch sử thay đổi",
        "Lãi mặc định 20%, làm tròn giá 5.000 ₫, phí đóng gói 10.000 ₫, cọc mặc định",
        "Mọi thay đổi lưu lại ai sửa, lúc nào, giá trị cũ và mới",
      ]}
    />
  );
}
