import {
  Anchor,
  Archive,
  BarChart3,
  Boxes,
  ClipboardList,
  FileText,
  HandCoins,
  LayoutDashboard,
  Package,
  Settings,
  ShoppingBag,
  PackageCheck,
  Truck,
  UserCog,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import type { NavIcon } from "@/lib/nav";

export const NAV_ICONS: Record<NavIcon, LucideIcon> = {
  dashboard: LayoutDashboard,
  orders: ClipboardList,
  quotes: FileText,
  stock: Archive,
  purchases: ShoppingBag,
  batches: Package,
  deliveries: PackageCheck,
  products: Boxes,
  customers: Users,
  vendors: Anchor,
  carriers: Truck,
  payments: Wallet,
  receivables: HandCoins,
  reports: BarChart3,
  settings: Settings,
  users: UserCog,
};

/** Dữ liệu menu đã lọc quyền, an toàn để truyền sang Client Component. */
export type NavEntry = { href: string; label: string; labelJa: string; icon: NavIcon };
export type NavGroupEntry = { label: string; items: NavEntry[] };

export function isActivePath(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}
