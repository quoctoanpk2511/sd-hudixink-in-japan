import type { Metadata } from "next";
import { ModulePage } from "@/components/layout/module-page";

export const metadata: Metadata = { title: "Người bán" };

export default function Page() {
  return (
    <ModulePage
      href="/vendors"
      description="Cửa hàng và nơi mua hàng tại Nhật."
      bullets={[
        "Danh sách người bán, cửa hàng, ghi chú giá",
        "Gom các dòng cần mua theo từng người bán",
        "Lịch sử các phiếu mua theo người bán",
      ]}
    />
  );
}
