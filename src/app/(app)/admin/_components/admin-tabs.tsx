import type { ReactNode } from "react";
import { AccessDenied } from "@/components/layout/access-denied";
import { LinkTabs } from "@/components/layout/link-tabs";
import { PageHeader } from "@/components/layout/page-header";
import { getSessionUser } from "@/components/layout/session";
import { getT } from "@/i18n/server";
import { can } from "@/lib/auth";
import { allowedAdminTabs, type AdminTabKey } from "./admin-tabs-meta";

/**
 * Khung chung của các trang quản trị: kiểm tra quyền TRƯỚC khi hiện mô tả và thanh tab.
 * Không có quyền: chỉ tiêu đề + thông báo, không lộ các tab quản trị. Có quyền: chỉ hiện tab được phép mở.
 * Phải nằm trong <Suspense> (đọc phiên đăng nhập).
 */
export async function AdminFrame({
  active,
  title,
  titleJa,
  description,
  children,
}: {
  active: AdminTabKey;
  title: string;
  titleJa: string;
  description: string;
  children: ReactNode;
}) {
  const [user, t] = await Promise.all([getSessionUser(), getT()]);
  const tabs = allowedAdminTabs((p) => can(user, p));
  if (!tabs.some((tab) => tab.key === active)) {
    return (
      <>
        <PageHeader title={title} titleJa={titleJa} />
        <AccessDenied />
      </>
    );
  }
  const labels: Record<AdminTabKey, string> = {
    users: t("admin.tabUsers"),
    roles: t("admin.tabRoles"),
    audit: t("admin.tabAudit"),
  };
  return (
    <>
      <PageHeader title={title} titleJa={titleJa} description={description} />
      {tabs.length > 1 ? (
        <LinkTabs
          tabs={tabs.map((tab) => ({ key: tab.key, href: tab.href, label: labels[tab.key] }))}
          active={active}
          label={t("admin.tabsLabel")}
        />
      ) : null}
      {children}
    </>
  );
}
