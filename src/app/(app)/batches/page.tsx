import type { Metadata } from "next";
import { ModulePage } from "@/components/layout/module-page";

export const metadata: Metadata = { title: "Đợt hàng" };

export default function Page() {
  return (
    <ModulePage
      href="/batches"
      description="Quản lý từng chuyến hàng từ Nhật về Việt Nam."
      bullets={[
        "Danh sách đợt, thùng và hàng trong thùng",
        "Chọn cách tính cân (thực tế hoặc quy đổi) cho từng đơn vị vận chuyển",
        "Nhập chi phí và phân bổ cước theo cân hoặc theo giá trị",
        "Báo cáo theo đợt, đóng sổ đợt, xuất Excel",
      ]}
    />
  );
}
