import type { Metadata } from "next";
import { ModulePage } from "@/components/layout/module-page";

export const metadata: Metadata = { title: "Thanh toán" };

export default function Page() {
  return (
    <ModulePage
      href="/payments"
      description="Ghi nhận tiền cọc, thanh toán và công nợ phải thu."
      bullets={[
        "Ghi nhận cọc và các lần thanh toán của khách",
        "Theo dõi công nợ theo khách",
        "Tạo mã VietQR để khách chuyển khoản (Giai đoạn 2)",
      ]}
    />
  );
}
