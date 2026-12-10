import type { ReactNode } from "react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { LoadingText, type LoadingKey } from "./loading-text";

/** Vỏ chung của mọi khung chờ: role="status" + chữ đọc cho trình đọc màn hình. */
export function PageSkeletonFrame({ children, label = "default" }: { children: ReactNode; label?: LoadingKey }) {
  return (
    <div role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">
        <LoadingText k={label} />
      </span>
      {children}
    </div>
  );
}

/** Tiêu đề trang: tiêu đề + phụ đề tiếng Nhật + mô tả + vạch shu. Chiều cao khớp PageHeader. */
export function HeaderSkeleton({ actions = false }: { actions?: boolean }) {
  return (
    <div className="mb-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-baseline gap-3">
            <Skeleton className="h-8 w-44" />
            <Skeleton className="h-5 w-14" />
          </div>
          <Skeleton className="mt-3 h-4 w-80 max-w-full" />
        </div>
        {actions ? <Skeleton className="h-11 w-36 shrink-0" /> : null}
      </div>
      <div className="relative mt-5 h-px bg-line">
        <span className="absolute -top-px left-0 h-[3px] w-10 rounded-full bg-line-strong" />
      </div>
    </div>
  );
}

/** Hàng thẻ số liệu (StatCard). */
export function StatsRowSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {Array.from({ length: count }, (_, i) => (
        <Card key={i}>
          <CardContent className="space-y-3 pt-5">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-7 w-28" />
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

/** Thanh lọc / tìm kiếm phía trên danh sách. */
export function FilterBarSkeleton() {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
      <Skeleton className="h-11 w-full sm:max-w-sm" />
      <Skeleton className="h-11 w-full sm:w-44" />
    </div>
  );
}

/**
 * Danh sách: dưới 1024px là các thẻ xếp dọc, từ 1024px là bảng.
 * Chiều cao cố định để không giật bố cục khi nội dung thật tới.
 */
export function ListBodySkeleton({ rows = 6, columns = 5 }: { rows?: number; columns?: number }) {
  return (
    <>
      <div className="space-y-3 lg:hidden">
        {Array.from({ length: rows }, (_, i) => (
          <Card key={i}>
            <CardContent className="flex items-center justify-between gap-4 pt-4 pb-4">
              <div className="min-w-0 flex-1 space-y-2.5">
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-3 w-1/2" />
              </div>
              <Skeleton className="h-6 w-20 shrink-0 rounded-full" />
            </CardContent>
          </Card>
        ))}
      </div>
      <Card className="hidden overflow-hidden lg:block">
        <div className="flex items-center gap-6 border-b border-line bg-surface/60 px-5 py-3">
          {Array.from({ length: columns }, (_, i) => (
            <Skeleton key={i} className={i === 0 ? "h-3 w-32" : "h-3 flex-1"} />
          ))}
        </div>
        {Array.from({ length: rows }, (_, r) => (
          <div key={r} className="flex h-14 items-center gap-6 border-b border-line px-5 last:border-b-0">
            {Array.from({ length: columns }, (_, i) => (
              <Skeleton key={i} className={i === 0 ? "h-4 w-32" : "h-4 flex-1"} />
            ))}
          </div>
        ))}
      </Card>
    </>
  );
}

type ListPageSkeletonProps = {
  rows?: number;
  columns?: number;
  /** Có thanh tìm / lọc không. */
  filters?: boolean;
  /** Có nút hành động ở tiêu đề không. */
  actions?: boolean;
  stats?: number;
  label?: LoadingKey;
};

export function ListPageSkeleton({
  rows = 6,
  columns = 5,
  filters = true,
  actions = true,
  stats = 0,
  label = "list",
}: ListPageSkeletonProps) {
  return (
    <PageSkeletonFrame label={label}>
      <HeaderSkeleton actions={actions} />
      <div className="space-y-5">
        {stats > 0 ? <StatsRowSkeleton count={stats} /> : null}
        {filters ? <FilterBarSkeleton /> : null}
        <ListBodySkeleton rows={rows} columns={columns} />
      </div>
    </PageSkeletonFrame>
  );
}

/** Thẻ thông tin dạng lưới các cặp nhãn / giá trị. */
function SummaryCardSkeleton({ fields = 8 }: { fields?: number }) {
  return (
    <Card>
      <CardHeader>
        <Skeleton className="h-5 w-48" />
        <Skeleton className="h-4 w-64 max-w-full" />
      </CardHeader>
      <CardContent className="grid grid-cols-2 gap-x-4 gap-y-5 lg:grid-cols-4">
        {Array.from({ length: fields }, (_, i) => (
          <div key={i} className="space-y-2">
            <Skeleton className="h-3 w-16" />
            <Skeleton className="h-5 w-full max-w-32" />
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

type DetailPageSkeletonProps = {
  /** Số thẻ nội dung dưới thẻ tóm tắt. */
  cards?: number;
  stats?: number;
  tabs?: boolean;
  actions?: boolean;
  label?: LoadingKey;
};

/** Trang chi tiết: tiêu đề, thẻ tóm tắt, (tab), danh sách dòng. */
export function DetailPageSkeleton({
  cards = 1,
  stats = 0,
  tabs = false,
  actions = true,
  label = "detail",
}: DetailPageSkeletonProps) {
  return (
    <PageSkeletonFrame label={label}>
      <HeaderSkeleton actions={actions} />
      <div className="space-y-6">
        {stats > 0 ? <StatsRowSkeleton count={stats} /> : null}
        <SummaryCardSkeleton />
        {tabs ? <Skeleton className="h-11 w-full max-w-md rounded-full" /> : null}
        {Array.from({ length: cards }, (_, i) => (
          <Card key={i}>
            <CardHeader>
              <Skeleton className="h-5 w-40" />
            </CardHeader>
            <CardContent className="space-y-3">
              {Array.from({ length: 3 }, (_, j) => (
                <Skeleton key={j} className="h-14 w-full" />
              ))}
            </CardContent>
          </Card>
        ))}
      </div>
    </PageSkeletonFrame>
  );
}

/** Biểu mẫu: tiêu đề + các ô nhập cao 44px + hàng nút. */
export function FormPageSkeleton({
  fields = 6,
  sections = 1,
  label = "form",
}: {
  fields?: number;
  sections?: number;
  label?: LoadingKey;
}) {
  return (
    <PageSkeletonFrame label={label}>
      <HeaderSkeleton actions={false} />
      <div className="max-w-3xl space-y-6">
        {Array.from({ length: sections }, (_, s) => (
          <Card key={s}>
            <CardHeader>
              <Skeleton className="h-5 w-40" />
            </CardHeader>
            <CardContent className="grid gap-5 sm:grid-cols-2">
              {Array.from({ length: fields }, (_, i) => (
                <div key={i} className="space-y-2">
                  <Skeleton className="h-3.5 w-24" />
                  <Skeleton className="h-11 w-full" />
                </div>
              ))}
            </CardContent>
          </Card>
        ))}
        <div className="flex gap-3">
          <Skeleton className="h-11 w-32" />
          <Skeleton className="h-11 w-24" />
        </div>
      </div>
    </PageSkeletonFrame>
  );
}

/** Biểu đồ / báo cáo: thẻ số liệu + hai khối lớn. */
export function ReportPageSkeleton() {
  return (
    <PageSkeletonFrame label="report">
      <HeaderSkeleton actions={false} />
      <div className="space-y-6">
        <StatsRowSkeleton count={4} />
        <div className="grid gap-6 lg:grid-cols-2">
          <Skeleton className="h-64 w-full rounded-lg" />
          <Skeleton className="h-64 w-full rounded-lg" />
        </div>
      </div>
    </PageSkeletonFrame>
  );
}
