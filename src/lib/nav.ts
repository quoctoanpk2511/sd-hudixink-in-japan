import type { Messages } from "@/i18n/messages";
import { BALANCE_RULE, type PermissionRule } from "@/lib/permissions";

/** Khoá từ điển của menu (`nav.*`). */
export type NavLabelKey = keyof Messages["nav"];

/** Tên icon (lucide-react) — map sang component ở tầng UI. */
export type NavIcon =
  | "dashboard"
  | "orders"
  | "quotes"
  | "stock"
  | "purchases"
  | "batches"
  | "deliveries"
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
  /** Khoá từ điển `nav.<key>` (VI/EN). */
  labelKey: NavLabelKey;
  /** Phụ đề tiếng Nhật, mang tính trang trí. */
  labelJa: string;
  icon: NavIcon;
  permission?: PermissionRule;
  /** Thứ tự ưu tiên khi chọn 4 mục cho bottom nav trên mobile (nhỏ = ưu tiên). */
  mobilePriority?: number;
};

export type NavGroup = { labelKey: NavLabelKey; items: NavItem[] };

/** Nhóm đầu theo đúng thứ tự quy trình: Báo giá → Đơn bán → Đơn mua → Chuyến hàng → Giao hàng → Thu tiền. */
export const NAV_GROUPS: NavGroup[] = [
  {
    labelKey: "groupProcess",
    items: [
      { href: "/", labelKey: "dashboard", labelJa: "概要", icon: "dashboard", mobilePriority: 1 },
      { href: "/quotes", labelKey: "quotes", labelJa: "見積", icon: "quotes", permission: "quote.write", mobilePriority: 3 },
      { href: "/orders", labelKey: "orders", labelJa: "注文", icon: "orders", permission: "order.read", mobilePriority: 2 },
      { href: "/purchases", labelKey: "purchases", labelJa: "仕入", icon: "purchases", permission: "purchase.write", mobilePriority: 3 },
      { href: "/batches", labelKey: "batches", labelJa: "出荷便", icon: "batches", permission: "batch.write", mobilePriority: 4 },
      {
        href: "/deliveries",
        labelKey: "deliveries",
        labelJa: "配達",
        icon: "deliveries",
        permission: { allOf: ["status.vn", "order.read"] },
        mobilePriority: 6,
      },
      { href: "/payments", labelKey: "payments", labelJa: "入金", icon: "payments", permission: "payment.read", mobilePriority: 5 },
    ],
  },
  {
    labelKey: "groupMonitoring",
    items: [
      { href: "/receivables", labelKey: "receivables", labelJa: "売掛金", icon: "receivables", permission: BALANCE_RULE, mobilePriority: 5 },
      { href: "/stock", labelKey: "stock", labelJa: "在庫", icon: "stock", permission: "order.read" },
      { href: "/reports", labelKey: "reports", labelJa: "報告", icon: "reports", permission: "report.revenue" },
    ],
  },
  {
    labelKey: "groupMasterData",
    items: [
      { href: "/products", labelKey: "products", labelJa: "商品", icon: "products", permission: "product.read", mobilePriority: 6 },
      { href: "/customers", labelKey: "customers", labelJa: "顧客", icon: "customers", permission: "customer.read", mobilePriority: 4 },
      { href: "/vendors", labelKey: "vendors", labelJa: "仕入先", icon: "vendors", permission: "vendor.write" },
      { href: "/carriers", labelKey: "carriers", labelJa: "配送", icon: "carriers", permission: "carrier.write" },
    ],
  },
  {
    labelKey: "groupAdmin",
    items: [
      { href: "/settings", labelKey: "settings", labelJa: "設定", icon: "settings", permission: { anyOf: ["settings.write", "settings.fx", "settings.markup"] } },
      { href: "/admin/users", labelKey: "users", labelJa: "利用者", icon: "users", permission: "user.manage" },
    ],
  },
];
