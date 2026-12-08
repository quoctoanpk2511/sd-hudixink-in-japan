import type { Metadata } from "next";
import { ModulePage } from "@/components/layout/module-page";

export const metadata: Metadata = { title: "Báo cáo" };

export default function Page() {
  return (
    <ModulePage
      href="/reports"
      description="Doanh thu, lợi nhuận theo đợt, khách và sản phẩm."
      bullets={[
        "Báo cáo theo đợt, khớp số liệu với file Excel Đợt 1",
        "Báo cáo theo khách, sản phẩm và tháng",
        "Lợi nhuận ước tính so với thực tế (chỉ người có quyền)",
        "Xuất Excel",
      ]}
    />
  );
}
