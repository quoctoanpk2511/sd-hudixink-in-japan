import { LinkTabs } from "@/components/layout/link-tabs";
import { getT } from "@/i18n/server";

/** Tab chuyển giữa các trang quản trị (link thật, server component). */
export async function AdminTabs({ active }: { active: "users" | "roles" | "audit" }) {
  const t = await getT();
  const tabs = [
    { href: "/admin/users", key: "users", label: t("admin.tabUsers") },
    { href: "/admin/roles", key: "roles", label: t("admin.tabRoles") },
    { href: "/admin/audit", key: "audit", label: t("admin.tabAudit") },
  ];
  return <LinkTabs tabs={tabs} active={active} label={t("admin.tabsLabel")} />;
}
