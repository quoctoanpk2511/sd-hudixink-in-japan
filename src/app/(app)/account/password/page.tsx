import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { getT } from "@/i18n/server";
import { ChangePasswordForm } from "./password-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("nav.changePassword") };
}

/** Mọi người dùng đã đăng nhập đều tự đổi được mật khẩu của mình (không cần quyền riêng). */
export default async function Page() {
  const t = await getT();
  return (
    <>
      <PageHeader title={t("nav.changePassword")} titleJa="パスワード変更" description={t("account.password.description")} />
      <Card className="max-w-lg">
        <CardContent className="pt-6">
          <ChangePasswordForm />
        </CardContent>
      </Card>
    </>
  );
}
