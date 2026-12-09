import { BALANCE_RULE, type PermissionRule } from "@/lib/permissions";

/** Tên icon (lucide-react) — map sang component ở tầng UI. */
export type NavIcon =
  | "dashboard"
  | "orders"
  | "quotes"
  | "stock"
  | "purchases"
  | "batches"
  | "products"
  | "customers"
  | "vendors"
  | "carriers"
  | "payments"
  | "receivables"
  | "reports"
  | "settings"
  | "users";

export type NavItem = {
  href: string;
  label: string;
  /** Phụ đề tiếng Nhật, mang tính trang trí. */
  labelJa: string;
  icon: NavIcon;
  permission?: PermissionRule;
  /** Thứ tự ưu tiên khi chọn 4 mục cho bottom nav trên mobile (nhỏ = ưu tiên). */
  mobilePriority?: number;
};

export type NavGroup = { label: string; items: NavItem[] };

export const NAV_GROUPS: NavGroup[] = [
  {
    label: "Bán hàng",
    items: [
      { href: "/", label: "Tổng quan", labelJa: "概要", icon: "dashboard", mobilePriority: 1 },
      { href: "/orders", label: "Đơn hàng", labelJa: "注文", icon: "orders", permission: "order.read", mobilePriority: 2 },
      { href: "/quotes", label: "Báo giá", labelJa: "見積", icon: "quotes", permission: "quote.write", mobilePriority: 3 },
      { href: "/stock", label: "Hàng tồn", labelJa: "在庫", icon: "stock", permission: "order.read" },
      { href: "/payments", label: "Thanh toán", labelJa: "入金", icon: "payments", permission: "payment.read", mobilePriority: 5 },
      { href: "/receivables", label: "Công nợ", labelJa: "売掛金", icon: "receivables", permission: BALANCE_RULE, mobilePriority: 5 },
    ],
  },
  {
    label: "Mua & vận chuyển",
    items: [
      { href: "/purchases", label: "Phiếu mua", labelJa: "仕入", icon: "purchases", permission: "purchase.write", mobilePriority: 3 },
      { href: "/batches", label: "Đợt hàng", labelJa: "出荷便", icon: "batches", permission: "batch.write", mobilePriority: 4 },
    ],
  },
  {
    label: "Danh mục",
    items: [
      { href: "/products", label: "Sản phẩm", labelJa: "商品", icon: "products", permission: "product.read", mobilePriority: 6 },
      { href: "/customers", label: "Khách hàng", labelJa: "顧客", icon: "customers", permission: "customer.read", mobilePriority: 4 },
      { href: "/vendors", label: "Người bán", labelJa: "仕入先", icon: "vendors", permission: "vendor.write" },
      { href: "/carriers", label: "Vận chuyển", labelJa: "配送", icon: "carriers", permission: "carrier.write" },
    ],
  },
  {
    label: "Quản trị",
    items: [
      { href: "/reports", label: "Báo cáo", labelJa: "報告", icon: "reports", permission: "report.revenue" },
      { href: "/settings", label: "Cài đặt", labelJa: "設定", icon: "settings", permission: { anyOf: ["settings.write", "settings.fx"] } },
      { href: "/admin/users", label: "Người dùng", labelJa: "利用者", icon: "users", permission: "user.manage" },
    ],
  },
];
