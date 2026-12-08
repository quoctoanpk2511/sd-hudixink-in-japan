import type { Metadata } from "next";
import { ModulePage } from "@/components/layout/module-page";

export const metadata: Metadata = { title: "Khách hàng" };

export default function Page() {
  return (
    <ModulePage
      href="/customers"
      description="Thông tin người mua và công nợ."
      bullets={[
        "Hồ sơ khách: người đặt (Sold-to) và người nhận (Ship-to)",
        "Xem công nợ và lịch sử đơn của từng khách",
        "Ghi chú liên hệ và địa chỉ giao hàng",
      ]}
    />
  );
}
