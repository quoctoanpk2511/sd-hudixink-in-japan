import type { Metadata } from "next";
import { Suspense } from "react";
import { CheckCircle2, CircleDashed, Clock, FileQuestion, Inbox, TrendingUp, Wallet } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { can } from "@/lib/auth";
import { getSessionUser } from "@/components/layout/session";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Tổng quan" };

async function Greeting() {
  const user = await getSessionUser();
  const name = user.fullName.trim().split(/\s+/).at(-1) ?? user.fullName;
  return (
    <>
      Xin chào, {name}
    </>
  );
}

function KpiCard({ label, icon: Icon, accent = false }: { label: string; icon: LucideIcon; accent?: boolean }) {
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm text-ink-muted">{label}</p>
        <span
          className={cn(
            "flex size-8 items-center justify-center rounded-md",
            accent ? "bg-shu-soft text-shu-ink" : "bg-primary-soft text-primary",
          )}
        >
          <Icon className="size-4" aria-hidden="true" />
        </span>
      </div>
      <p className="mt-3 font-serif text-3xl font-semibold text-ink" aria-label="Chưa có số liệu">
        —
      </p>
      <p className="mt-1 text-xs text-ink-muted">Có từ Giai đoạn 1</p>
    </Card>
  );
}

async function KpiGrid() {
  const user = await getSessionUser();
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <KpiCard label="Doanh thu tháng" icon={TrendingUp} />
      {can(user, "finance.view_profit") ? <KpiCard label="Lợi nhuận gộp" icon={Wallet} /> : null}
      <KpiCard label="Dòng cần xác nhận" icon={FileQuestion} accent />
      <KpiCard label="Chờ báo giá" icon={Clock} />
    </div>
  );
}

function KpiSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-hidden="true">
      {Array.from({ length: 4 }).map((_, i) => (
        <Card key={i} className="p-5">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="mt-4 h-8 w-20" />
          <Skeleton className="mt-3 h-3 w-24" />
        </Card>
      ))}
    </div>
  );
}

const PHASES = [
  { name: "Giai đoạn 0", title: "Nền tảng", note: "Đăng nhập, phân quyền, giao diện", done: true },
  { name: "Giai đoạn 1", title: "Thay thế Excel", note: "Sản phẩm, đơn hàng, phiếu mua, báo giá, đợt", done: false },
  { name: "Giai đoạn 2", title: "Vận hành", note: "Công nợ, danh sách đi mua, báo cáo, dashboard", done: false },
  { name: "Giai đoạn 3", title: "Mở rộng", note: "PWA, quét mã JAN, cổng khách hàng", done: false },
];

export default function DashboardPage() {
  return (
    <>
      <PageHeader
        title="Tổng quan"
        titleJa="概要"
        description="Bức tranh nhanh về đơn hàng, báo giá và doanh thu."
      />
      <p className="animate-fade-up mb-6 font-serif text-xl text-ink">
        <Suspense fallback={<Skeleton className="inline-block h-6 w-48 align-middle" />}>
          <Greeting />
        </Suspense>
      </p>

      <Suspense fallback={<KpiSkeleton />}>
        <KpiGrid />
      </Suspense>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle>Việc cần làm</CardTitle>
            <CardDescription>Dòng cần xác nhận, báo giá đang chờ, hàng sắp về.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col items-center rounded-md border border-dashed border-line-strong px-4 py-10 text-center">
              <Inbox className="size-7 text-ink-muted" strokeWidth={1.5} aria-hidden="true" />
              <p className="mt-3 text-sm font-medium">Chưa có việc nào</p>
              <p className="mt-1 text-sm text-ink-muted">Danh sách sẽ hiện khi bạn bắt đầu nhập đơn hàng.</p>
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Lộ trình triển khai</CardTitle>
            <CardDescription>Giai đoạn 0 đã hoàn thành.</CardDescription>
          </CardHeader>
          <CardContent>
            <ol className="relative space-y-4 border-l border-line pl-6">
              {PHASES.map((p) => (
                <li key={p.name} className="relative">
                  <span
                    aria-hidden="true"
                    className={cn(
                      "absolute top-0.5 -left-[34px] flex size-5 items-center justify-center rounded-full bg-card",
                      p.done ? "text-matcha" : "text-line-strong",
                    )}
                  >
                    {p.done ? <CheckCircle2 className="size-5" /> : <CircleDashed className="size-5" />}
                  </span>
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-medium">
                      {p.name} · {p.title}
                    </p>
                    <Badge variant={p.done ? "matcha" : "neutral"}>{p.done ? "Hoàn thành" : "Sắp tới"}</Badge>
                  </div>
                  <p className="mt-0.5 text-xs text-ink-muted">{p.note}</p>
                </li>
              ))}
            </ol>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
