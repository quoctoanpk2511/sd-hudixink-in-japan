/** Các tab của trang Cài đặt, theo thứ tự hiển thị. */
export const SETTINGS_TABS = ["pricing", "defaults", "payment", "security", "data"] as const;
export type SettingsTab = (typeof SETTINGS_TABS)[number];

/** Quyền đã tính sẵn của người xem (theo quyền, không theo tên vai trò). */
export type SettingsAccess = {
  fx: boolean;
  markup: boolean;
  write: boolean;
  import: boolean;
  backup: boolean;
};

/** Tab người xem được thấy: tab nào không có nội dung cho họ thì ẩn. */
export function visibleTabs(a: SettingsAccess): SettingsTab[] {
  const has: Record<SettingsTab, boolean> = {
    pricing: a.fx || a.markup,
    defaults: a.write,
    payment: a.write,
    security: a.write,
    data: a.import || a.backup,
  };
  return SETTINGS_TABS.filter((tab) => has[tab]);
}

/** Tab đang mở: lấy từ ?tab= nếu hợp lệ và được phép, không thì tab đầu tiên. */
export function pickTab(requested: unknown, visible: readonly SettingsTab[]): SettingsTab | null {
  const want = Array.isArray(requested) ? requested[0] : requested;
  return visible.find((tab) => tab === want) ?? visible[0] ?? null;
}
