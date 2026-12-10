import { Card, CardContent } from "@/components/ui/card";
import { LoadingText } from "@/components/layout/loading-text";
import { Skeleton } from "@/components/ui/skeleton";

/** Khung chờ cho trang danh sách: thanh tìm + vài dòng. */
export function ListSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div role="status" aria-live="polite" className="space-y-5">
      <span className="sr-only">
        <LoadingText k="list" />
      </span>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Skeleton className="h-11 w-full sm:max-w-sm" />
        <Skeleton className="h-11 w-36" />
      </div>
      <Skeleton className="h-9 w-72 max-w-full rounded-full" />
      <div className="space-y-3">
        {Array.from({ length: rows }, (_, i) => (
          <Skeleton key={i} className="h-16 w-full" />
        ))}
      </div>
    </div>
  );
}

/** Khung chờ cho trang chi tiết / biểu mẫu. */
export function DetailSkeleton({ cards = 2 }: { cards?: number }) {
  return (
    <div role="status" aria-live="polite" className="space-y-6">
      <span className="sr-only">
        <LoadingText k="detail" />
      </span>
      <div>
        <Skeleton className="h-8 w-64" />
        <Skeleton className="mt-3 h-4 w-80 max-w-full" />
        <div className="mt-5 h-px bg-line" />
      </div>
      {Array.from({ length: cards }, (_, i) => (
        <Card key={i}>
          <CardContent className="space-y-3 pt-5">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-11 w-full" />
            <Skeleton className="h-11 w-full" />
            <Skeleton className="h-11 w-2/3" />
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
