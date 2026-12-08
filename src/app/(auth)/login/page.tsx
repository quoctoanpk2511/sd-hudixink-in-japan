import type { Metadata } from "next";
import { TriangleAlert } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { Seigaiha } from "@/components/brand/seigaiha";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Đăng nhập" };

export default function LoginPage() {
  const configured = getSupabaseEnv() !== null;
  return (
    <div className="grid min-h-dvh grid-rows-[auto_1fr] lg:grid-cols-[1.05fr_1fr] lg:grid-rows-1">
      <section className="relative overflow-hidden bg-sidebar text-sidebar-ink">
        <Seigaiha color="#ffffff" base="var(--color-sidebar)" opacity={0.08} />
        {/* Mobile: tiêu đề gọn */}
        <div className="relative flex items-center px-6 py-5 lg:hidden">
          <Logo size="sm" inverted />
        </div>
        {/* Desktop: panel lớn */}
        <div className="relative hidden h-full flex-col justify-between p-14 lg:flex">
          <Logo size="lg" inverted />
          <div>
            <p lang="ja" className="font-jp text-4xl leading-snug font-medium text-white xl:text-5xl">
              日本から、
              <br />
              心を込めて
            </p>
            <div aria-hidden="true" className="my-6 h-[3px] w-12 rounded-full bg-shu" />
            <p className="font-serif text-lg text-sidebar-muted">Từ Nhật Bản, gửi trọn tâm ý</p>
          </div>
          <p className="text-xs text-sidebar-muted">Hệ thống nội bộ quản lý mua hộ mỹ phẩm và thực phẩm chức năng</p>
        </div>
      </section>

      <main className="flex items-center justify-center px-4 py-10 sm:px-6">
        <div className="animate-fade-up w-full max-w-sm">
          <Card className="shadow-pop">
            <CardHeader className="pt-7">
              <CardTitle className="text-xl">
                Đăng nhập <span lang="ja" className="ml-1 font-jp text-sm font-medium text-ink-muted">ログイン</span>
              </CardTitle>
              <CardDescription>Dùng tài khoản do quản trị viên cấp.</CardDescription>
            </CardHeader>
            <CardContent className="pb-7">
              {configured ? (
                <LoginForm />
              ) : (
                <div
                  role="alert"
                  className="flex gap-3 rounded-md border border-yamabuki/40 bg-yamabuki-soft p-3 text-sm text-yamabuki-ink"
                >
                  <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  <p>
                    Chưa cấu hình Supabase — sao chép <code className="font-mono">.env.example</code> thành{" "}
                    <code className="font-mono">.env.local</code>
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}
