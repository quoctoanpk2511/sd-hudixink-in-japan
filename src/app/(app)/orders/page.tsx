import type { Metadata } from "next";
import { ModulePage } from "@/components/layout/module-page";

export const metadata: Metadata = { title: "Đơn hàng" };

export default function Page() {
  return (
    <ModulePage
      href="/orders"
      description="Tạo đơn nhanh, khớp SKU và theo dõi trạng thái từng dòng hàng."
      bullets={[
        "Tạo đơn nhanh cho khách, dán danh sách và khớp với sản phẩm theo SKU",
        "Theo dõi trạng thái từng dòng: đã mua, đóng gói, đã chuyển, đã về VN, đã giao",
        "Ghi nhận % cọc, cờ cần xác nhận, một đơn có thể đi nhiều đợt",
        "Đổi trạng thái hàng loạt, xem lịch sử chứng từ",
      ]}
    />
  );
}
