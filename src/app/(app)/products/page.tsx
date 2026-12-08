import type { Metadata } from "next";
import { ModulePage } from "@/components/layout/module-page";

export const metadata: Metadata = { title: "Sản phẩm" };

export default function Page() {
  return (
    <ModulePage
      href="/products"
      description="Danh mục sản phẩm mỹ phẩm và thực phẩm chức năng."
      bullets={[
        "Sản phẩm với biến thể, bí danh và mã JAN",
        "Tìm kiếm nhanh theo tên, thương hiệu, SKU",
        "Tên gốc tiếng Nhật đi kèm tên tiếng Việt",
        "Nhập danh sách sản phẩm từ Excel",
      ]}
    />
  );
}
