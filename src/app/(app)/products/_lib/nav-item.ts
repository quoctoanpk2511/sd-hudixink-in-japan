import { vi } from "@/i18n/messages/vi";
import { NAV_GROUPS } from "@/lib/nav";

/** Tên + phụ đề tiếng Nhật của mục menu (nguồn: NAV_GROUPS). */
export function getNavItem(href: string) {
  for (const group of NAV_GROUPS) {
    const item = group.items.find((i) => i.href === href);
    // Tạm thời nhãn tiếng Việt; màn nào chuyển i18n thì dùng t(`nav.${labelKey}`).
    if (item) return { ...item, label: vi.nav[item.labelKey] };
  }
  throw new Error(`Không tìm thấy mục menu cho ${href}`);
}
