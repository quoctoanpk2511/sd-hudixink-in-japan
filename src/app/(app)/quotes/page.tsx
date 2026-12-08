import type { Metadata } from "next";
import { ModulePage } from "@/components/layout/module-page";

export const metadata: Metadata = { title: "Báo giá" };

export default function Page() {
  return (
    <ModulePage
      href="/quotes"
      description="Chốt giá bán dựa trên giá gợi ý và gửi báo giá cho khách."
      bullets={[
        "Màn Chờ báo giá gom theo khách, hiển thị giá vốn và giá gợi ý",
        "Sửa giá bán trực tiếp, làm tròn lên 5.000 ₫",
        "Sao chép nội dung báo giá để gửi khách",
        "Ghi nhận khách đồng ý hoặc từ chối",
      ]}
    />
  );
}
