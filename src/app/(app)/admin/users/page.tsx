import type { Metadata } from "next";
import { ModulePage } from "@/components/layout/module-page";

export const metadata: Metadata = { title: "Người dùng" };

export default function Page() {
  return (
    <ModulePage
      href="/admin/users"
      description="Quản lý tài khoản, vai trò và phân quyền."
      bullets={[
        "Tạo, khoá và mở tài khoản người dùng",
        "Gán vai trò Super Admin, Admin JP, Admin VN",
        "Tạo vai trò mới và chọn quyền chi tiết (Giai đoạn 2)",
      ]}
    />
  );
}
