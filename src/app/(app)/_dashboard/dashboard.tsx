import Link from "next/link";
import type { ReactNode } from "react";
import {
  CalendarClock,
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
import { StatCard, type StatTone } from "@/components/ui/stat-card";
import { formatVND } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getT } from "@/i18n/server";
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
  detailLabel,
}: {
  href: string;
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  tone: StatTone;
  icon: ReactNode;
  detailLabel: string;
}) {
  return (
    <Link href={href} className={LINK_CLASS} aria-label={detailLabel}>
      <StatCard label={label} value={value} hint={hint} tone={tone} icon={icon} className="h-full" />
    </Link>
  );
}

type Task = { href: string; label: string; count: number; tone: "shu" | "yamabuki" | "ai"; icon: ReactNode };

export async function Dashboard() {
  const user = await getSessionUser();
  const t = await getT();
  const d = await loadDashboardData(user);
  const detail = (label: string) => t("dashboard.viewDetail", { label });

  const tasks: Task[] = [];
  if (d.needsReview) {
    tasks.push({ href: "/orders", label: t("dashboard.task.needsReview"), count: d.needsReview, tone: "shu", icon: <FileQuestion /> });
  }
  if (d.quoteQueue) {
    tasks.push({ href: "/quotes?tab=queue", label: t("dashboard.task.quoteQueue"), count: d.quoteQueue, tone: "ai", icon: <TrendingUp /> });
  }
  if (d.expiring) {
    tasks.push({ href: "/orders?tab=items&expiry=1", label: t("dashboard.task.expiring"), count: d.expiring, tone: "yamabuki", icon: <CalendarClock /> });
  }
  if (d.awaitingDeposit?.count) {
    tasks.push({
      href: "/payments?tab=deposit",
      label: t("dashboard.task.awaitingDeposit"),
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
        <Alert variant="warning">{t("dashboard.warnPartial")}</Alert>
      ) : null}

      {hasAnyKpi ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {d.needsReview !== null ? (
            <KpiLink
              href="/orders"
              label={t("dashboard.kpi.needsReview")}
              detailLabel={detail(t("dashboard.kpi.needsReview"))}
              value={d.needsReview}
              hint={t("dashboard.kpi.needsReviewHint")}
              tone="shu"
              icon={<FileQuestion />}
            />
          ) : null}
          {d.quoteQueue !== null ? (
            <KpiLink
              href="/quotes?tab=queue"
              label={t("dashboard.kpi.quoteQueue")}
              detailLabel={detail(t("dashboard.kpi.quoteQueue"))}
              value={d.quoteQueue}
              hint={t("dashboard.kpi.quoteQueueHint")}
              tone="ai"
              icon={<TrendingUp />}
            />
          ) : null}
          {d.quoteWaiting !== null ? (
            <KpiLink
              href="/quotes?tab=waiting"
              label={t("dashboard.kpi.quoteWaiting")}
              detailLabel={detail(t("dashboard.kpi.quoteWaiting"))}
              value={d.quoteWaiting}
              hint={d.quoteOldestDays ? t("dashboard.kpi.quoteOldest", { n: d.quoteOldestDays }) : t("dashboard.kpi.quoteNoOld")}
              tone="neutral"
              icon={<MessageSquareMore />}
            />
          ) : null}
          {d.awaitingDeposit !== null ? (
            <KpiLink
              href="/payments?tab=deposit"
              label={t("dashboard.kpi.awaitingDeposit")}
              detailLabel={detail(t("dashboard.kpi.awaitingDeposit"))}
              value={d.awaitingDeposit.count}
              hint={t("dashboard.kpi.shortfall", { amount: formatVND(d.awaitingDeposit.shortfallVnd) })}
              tone="yamabuki"
              icon={<Hourglass />}
            />
          ) : null}
          {d.batches !== null ? (
            <KpiLink
              href="/batches"
              label={t("dashboard.kpi.batches")}
              detailLabel={detail(t("dashboard.kpi.batches"))}
              value={`${d.batches.collecting} / ${d.batches.shipped}`}
              hint={t("dashboard.kpi.batchesHint")}
              tone="ai"
              icon={<Ship />}
            />
          ) : null}
          {d.receivableVnd !== null ? (
            <KpiLink
              href="/payments?tab=balance"
              label={t("dashboard.kpi.receivables")}
              detailLabel={detail(t("dashboard.kpi.receivables"))}
              value={formatVND(d.receivableVnd)}
              hint={t("dashboard.kpi.receivablesHint")}
              tone="shu"
              icon={<Scale />}
            />
          ) : null}
          {d.month ? (
            <KpiLink
              href="/reports?tab=months"
              label={t("dashboard.kpi.monthRevenue")}
              detailLabel={detail(t("dashboard.kpi.monthRevenue"))}
              value={formatVND(d.month.revenue)}
              hint={t("dashboard.kpi.lastMonth", { amount: formatVND(d.month.prevRevenue) })}
              tone="matcha"
              icon={<TrendingUp />}
            />
          ) : null}
          {d.month?.profit != null ? (
            <KpiLink
              href="/reports?tab=months"
              label={t("dashboard.kpi.monthProfit")}
              detailLabel={detail(t("dashboard.kpi.monthProfit"))}
              value={formatVND(d.month.profit)}
              hint={t("dashboard.kpi.lastMonth", { amount: formatVND(d.month.prevProfit) })}
              tone="matcha"
              icon={<Wallet />}
            />
          ) : null}
          {d.latestBatch?.revenueVnd != null ? (
            <KpiLink
              href="/reports"
              label={t("dashboard.kpi.revenue", { code: d.latestBatch.code })}
              detailLabel={detail(t("dashboard.kpi.revenue", { code: d.latestBatch.code }))}
              value={formatVND(d.latestBatch.revenueVnd)}
              hint={t("dashboard.kpi.latestBatch")}
              tone="matcha"
              icon={<Package />}
            />
          ) : null}
          {d.latestBatch?.profitVnd != null ? (
            <KpiLink
              href="/reports"
              label={t("dashboard.kpi.profit", { code: d.latestBatch.code })}
              detailLabel={detail(t("dashboard.kpi.profit", { code: d.latestBatch.code }))}
              value={formatVND(d.latestBatch.profitVnd)}
              hint={t("dashboard.kpi.latestBatch")}
              tone="matcha"
              icon={<Wallet />}
            />
          ) : null}
        </div>
      ) : (
        <Alert variant="info">{t("dashboard.noAccess")}</Alert>
      )}

      {hasAnyKpi ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("dashboard.todo.title")}</CardTitle>
            <CardDescription>{t("dashboard.todo.description")}</CardDescription>
          </CardHeader>
          <CardContent>
            {tasks.length === 0 ? (
              <div className="flex flex-col items-center rounded-md border border-dashed border-line-strong px-4 py-10 text-center">
                <CheckCircle2 className="size-7 text-matcha" strokeWidth={1.5} aria-hidden="true" />
                <p className="mt-3 text-sm font-medium">{t("dashboard.todo.emptyTitle")}</p>
                <p className="mt-1 text-sm text-ink-muted">{t("dashboard.todo.emptyBody")}</p>
              </div>
            ) : (
              <ul className="divide-y divide-line rounded-md border border-line">
                {tasks.map((task) => (
                  <li key={task.href}>
                    <Link
                      href={task.href}
                      className="flex min-h-14 items-center gap-3 px-4 py-2 transition-colors hover:bg-surface/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
                    >
                      <span
                        aria-hidden="true"
                        className={cn(
                          "flex size-8 shrink-0 items-center justify-center rounded-md [&_svg]:size-4",
                          task.tone === "shu" && "bg-shu-soft text-shu-ink",
                          task.tone === "yamabuki" && "bg-yamabuki-soft text-yamabuki-ink",
                          task.tone === "ai" && "bg-primary-soft text-primary",
                        )}
                      >
                        {task.icon}
                      </span>
                      <span className="min-w-0 flex-1 text-sm">{task.label}</span>
                      <span className="font-serif text-lg font-semibold tabular-nums">{task.count}</span>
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

export { DashboardSkeleton } from "./dashboard-skeleton";
