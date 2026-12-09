"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState, type ReactNode } from "react";
import { DashboardSkeleton } from "@/app/(app)/_dashboard/dashboard-skeleton";
import { isInternalNavigation, isPageChange, skeletonKindFor, type RouteSkeletonKind } from "@/lib/route-skeleton";
import { endNavPending, peekNavTarget, startNavPending, useNavTarget } from "./nav-progress";
import {
  DetailPageSkeleton,
  FormPageSkeleton,
  HeaderSkeleton,
  ListPageSkeleton,
  PageSkeletonFrame,
  ReportPageSkeleton,
} from "./page-skeletons";

/** Hiện skeleton nếu chờ lâu hơn chừng này (tránh nháy khi trang đã prefetch, đổi gần như tức thì). */
const SHOW_DELAY_MS = 150;
/** Phòng hờ: không bao giờ kẹt skeleton quá lâu (ví dụ điều hướng bị huỷ). */
const MAX_PENDING_MS = 10_000;

function Skeleton({ kind }: { kind: RouteSkeletonKind }) {
  switch (kind) {
    case "dashboard":
      return (
        <PageSkeletonFrame label="Đang tải tổng quan…">
          <HeaderSkeleton />
          <DashboardSkeleton />
        </PageSkeletonFrame>
      );
    case "detail":
      return <DetailPageSkeleton cards={2} />;
    case "form":
      return <FormPageSkeleton />;
    case "report":
      return <ReportPageSkeleton />;
    default:
      return <ListPageSkeleton />;
  }
}

/**
 * URL thay đổi (kể cả chỉ query) → kết thúc chờ. Cần Suspense vì useSearchParams.
 * Sang trang khác do bấm link: cuộn lên đầu (lúc trang mới commit, vùng nội dung còn đang ẩn
 * nên cơ chế cuộn của Next có thể bỏ qua).
 */
function UrlWatcher() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  useEffect(() => {
    if (peekNavTarget()?.pageChange) window.scrollTo({ top: 0 });
    endNavPending();
  }, [pathname, search]);
  return null;
}

/**
 * Vùng nội dung chính: bấm bất kỳ link nội bộ nào thì thay trang cũ bằng skeleton của trang đích
 * ngay lập tức, không chờ máy chủ. Trang cũ vẫn được giữ (chỉ ẩn) để không mất trạng thái nếu điều hướng bị huỷ.
 */
export function MainPending({ children }: { children: ReactNode }) {
  const target = useNavTarget();
  const [show, setShow] = useState(false);

  useEffect(() => {
    function onClick(e: MouseEvent) {
      const el = e.target instanceof Element ? e.target.closest("a[href]") : null;
      if (!(el instanceof HTMLAnchorElement)) return;
      const ok = isInternalNavigation(
        { href: el.href, target: el.target, hasDownload: el.hasAttribute("download") },
        { href: window.location.href, origin: window.location.origin },
        e,
      );
      if (ok) startNavPending({ href: el.href, pageChange: isPageChange(el.href, window.location.href) });
    }
    // Pha capture trên window: chạy TRƯỚC listener ủy quyền của React (gắn ở document), vì <Link>
    // luôn preventDefault rồi tự điều hướng. Nghe ở pha bubble thì mọi click vào Link bị coi là đã huỷ.
    window.addEventListener("click", onClick, { capture: true });
    window.addEventListener("popstate", endNavPending);
    return () => {
      window.removeEventListener("click", onClick, { capture: true });
      window.removeEventListener("popstate", endNavPending);
    };
  }, []);

  useEffect(() => {
    if (!target) {
      const t = setTimeout(() => setShow(false), 0);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => setShow(true), SHOW_DELAY_MS);
    const guard = setTimeout(endNavPending, MAX_PENDING_MS);
    return () => {
      clearTimeout(t);
      clearTimeout(guard);
    };
  }, [target]);

  // Chỉ đổi query: giữ khung trang (chỉ thanh tiến trình chạy).
  const kind = target?.pageChange ? skeletonKindFor(new URL(target.href, "http://x").pathname) : null;
  const active = show && kind !== null;

  return (
    <>
      <Suspense fallback={null}>
        <UrlWatcher />
      </Suspense>
      {active ? <Skeleton kind={kind} /> : null}
      <div hidden={active}>{children}</div>
    </>
  );
}
