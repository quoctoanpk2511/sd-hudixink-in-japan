import { NAV_GROUPS } from "@/lib/nav";

/** Khoá tên (t(`nav.${labelKey}`)) + phụ đề tiếng Nhật của mục menu (nguồn: NAV_GROUPS). */
export function getNavItem(href: string) {
  for (const group of NAV_GROUPS) {
    const item = group.items.find((i) => i.href === href);
    if (item) return item;
  }
  throw new Error(`Không tìm thấy mục menu cho ${href}`);
}
