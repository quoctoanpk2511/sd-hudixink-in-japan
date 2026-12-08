import Link from "next/link";
import type { ReactNode } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  FileQuestion,
  Hourglass,
  MessageSquareMore,
  Package,
  Scale,
  Ship,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { getSessionUser } from "@/components/layout/session";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { StatCard, type StatTone } from "@/components/ui/stat-card";
import { formatVND } from "@/lib/format";
import { cn } from "@/lib/utils";
import { loadDashboardData } from "./dashboard-data";

const LINK_CLASS =
  "block rounded-lg transition-shadow hover:shadow-pop focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

function KpiLink({
  href,
  label,
  value,
  hint,
  tone,
  icon,
}: {
  href: string;
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  tone: StatTone;
  icon: ReactNode;
}) {
  return (
    <Link href={href} className={LINK_CLASS} aria-label={`${label}: xem chi tiết`}>
      <StatCard label={label} value={value} hint={hint} tone={tone} icon={icon} className="h-full" />
    </Link>
  );
}

type Task = { href: string; label: string; count: number; tone: "shu" | "yamabuki" | "ai"; icon: ReactNode };

export async function Dashboard() {
  const user = await getSessionUser();
  const d = await loadDashboardData(user);

  const tasks: Task[] = [];
  if (d.needsReview) {
    tasks.push({ href: "/orders", label: "Dòng đơn cần xác nhận", count: d.needsReview, tone: "shu", icon: <FileQuestion /> });
  }
  if (d.quoteQueue) {
    tasks.push({ href: "/quotes", label: "Dòng chờ báo giá", count: d.quoteQueue, tone: "ai", icon: <TrendingUp /> });
  }
  if (d.quoteOverdue) {
    tasks.push({
      href: "/quotes?tab=waiting",
      label: "Báo giá quá hạn, cần nhắc khách",
      count: d.quoteOverdue,
      tone: "shu",
      icon: <AlertTriangle />,
    });
  }
  if (d.awaitingDeposit?.count) {
    tasks.push({
      href: "/payments?tab=deposit",
      label: "Đơn chờ cọc",
      count: d.awaitingDeposit.count,
      tone: "yamabuki",
      icon: <Hourglass />,
    });
  }

  const hasAnyKpi =
    d.needsReview !== null ||
    d.quoteQueue !== null ||
    d.awaitingDeposit !== null ||
    d.batches !== null ||
    d.receivableVnd !== null ||
    d.latestBatch !== null;

  return (
    <div className="space-y-6">
      {d.errors > 0 ? (
        <Alert variant="warning">Một số số liệu chưa tải được, con số hiển thị có thể chưa đầy đủ.</Alert>
      ) : null}

      {hasAnyKpi ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {d.needsReview !== null ? (
            <KpiLink
              href="/orders"
              label="Dòng cần xác nhận"
              value={d.needsReview}
              hint="Khách ghi chú cần kiểm tra lại"
              tone="shu"
              icon={<FileQuestion />}
            />
          ) : null}
          {d.quoteQueue !== null ? (
            <KpiLink
              href="/quotes"
              label="Chờ báo giá"
              value={d.quoteQueue}
              hint="Đã mua, chưa có giá bán"
              tone="ai"
              icon={<TrendingUp />}
            />
          ) : null}
          {d.quoteWaiting !== null ? (
            <KpiLink
              href="/quotes?tab=waiting"
              label="Chờ khách phản hồi"
              value={d.quoteWaiting}
              hint={d.quoteOverdue ? `${d.quoteOverdue} dòng quá hạn` : "Không có dòng quá hạn"}
              tone={d.quoteOverdue ? "yamabuki" : "neutral"}
              icon={<MessageSquareMore />}
            />
          ) : null}
          {d.awaitingDeposit !== null ? (
            <KpiLink
              href="/payments?tab=deposit"
              label="Đơn chờ cọc"
              value={d.awaitingDeposit.count}
              hint={`Còn thiếu ${formatVND(d.awaitingDeposit.shortfallVnd)}`}
              tone="yamabuki"
              icon={<Hourglass />}
            />
          ) : null}
          {d.batches !== null ? (
            <KpiLink
              href="/batches"
              label="Đợt đang gom / đang về"
              value={`${d.batches.collecting} / ${d.batches.shipped}`}
              hint="Đang gom hàng / đang vận chuyển"
              tone="ai"
              icon={<Ship />}
            />
          ) : null}
          {d.receivableVnd !== null ? (
            <KpiLink
              href="/payments?tab=balance"
              label="Tổng công nợ"
              value={formatVND(d.receivableVnd)}
              hint="Khách còn phải trả sau khi giao"
              tone="shu"
              icon={<Scale />}
            />
          ) : null}
          {d.latestBatch?.revenueVnd != null ? (
            <KpiLink
              href="/reports"
              label={`Doanh thu ${d.latestBatch.code}`}
              value={formatVND(d.latestBatch.revenueVnd)}
              hint="Đợt gần nhất"
              tone="matcha"
              icon={<Package />}
            />
          ) : null}
          {d.latestBatch?.profitVnd != null ? (
            <KpiLink
              href="/reports"
              label={`Lợi nhuận ${d.latestBatch.code}`}
              value={formatVND(d.latestBatch.profitVnd)}
              hint="Đợt gần nhất"
              tone="matcha"
              icon={<Wallet />}
            />
          ) : null}
        </div>
      ) : (
        <Alert variant="info">Tài khoản của bạn chưa được cấp quyền xem số liệu tổng quan.</Alert>
      )}

      {hasAnyKpi ? (
        <Card>
          <CardHeader>
            <CardTitle>Việc cần làm</CardTitle>
            <CardDescription>Những mục đang chờ bạn xử lý.</CardDescription>
          </CardHeader>
          <CardContent>
            {tasks.length === 0 ? (
              <div className="flex flex-col items-center rounded-md border border-dashed border-line-strong px-4 py-10 text-center">
                <CheckCircle2 className="size-7 text-matcha" strokeWidth={1.5} aria-hidden="true" />
                <p className="mt-3 text-sm font-medium">Không có việc nào đang chờ</p>
                <p className="mt-1 text-sm text-ink-muted">Mọi thứ đã được xử lý.</p>
              </div>
            ) : (
              <ul className="divide-y divide-line rounded-md border border-line">
                {tasks.map((t) => (
                  <li key={t.label}>
                    <Link
                      href={t.href}
                      className="flex min-h-14 items-center gap-3 px-4 py-2 transition-colors hover:bg-surface/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
                    >
                      <span
                        aria-hidden="true"
                        className={cn(
                          "flex size-8 shrink-0 items-center justify-center rounded-md [&_svg]:size-4",
                          t.tone === "shu" && "bg-shu-soft text-shu-ink",
                          t.tone === "yamabuki" && "bg-yamabuki-soft text-yamabuki-ink",
                          t.tone === "ai" && "bg-primary-soft text-primary",
                        )}
                      >
                        {t.icon}
                      </span>
                      <span className="min-w-0 flex-1 text-sm">{t.label}</span>
                      <span className="font-serif text-lg font-semibold tabular-nums">{t.count}</span>
                      <ChevronRight className="size-4 shrink-0 text-ink-muted" aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="space-y-6" aria-hidden="true">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Card key={i} className="p-5">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="mt-4 h-8 w-20" />
            <Skeleton className="mt-3 h-3 w-24" />
          </Card>
        ))}
      </div>
      <Card>
        <CardHeader>
          <Skeleton className="h-5 w-32" />
        </CardHeader>
        <CardContent className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
