import type { Metadata } from "next";
import { ModulePage } from "@/components/layout/module-page";

export const metadata: Metadata = { title: "Vận chuyển" };

export default function Page() {
  return (
    <ModulePage
      href="/carriers"
      description="Đơn vị vận chuyển và cách tính cước."
      bullets={[
        "Cấu hình đơn vị vận chuyển, cách tính cân, hệ số quy đổi 6000",
        "Ước tính cước để gợi ý giá bán",
        "Gắn đơn vị vận chuyển với từng đợt hàng",
      ]}
    />
  );
}
