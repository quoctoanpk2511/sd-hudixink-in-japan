import type { Metadata } from "next";
import { ModulePage } from "@/components/layout/module-page";

export const metadata: Metadata = { title: "Phiếu mua" };

export default function Page() {
  return (
    <ModulePage
      href="/purchases"
      description="Ghi nhận việc đi mua tại Nhật: giá JPY, ngày mua và tỷ giá."
      bullets={[
        "Danh sách đi mua theo người bán, tick khi đã mua",
        "Nhập giá ¥, tỷ giá hiện hành tự điền và được lưu cố định vào phiếu",
        "Gắn phiếu mua với dòng đơn hàng và đợt hàng",
      ]}
    />
  );
}
