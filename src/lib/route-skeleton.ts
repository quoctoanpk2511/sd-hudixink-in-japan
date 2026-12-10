/**
 * Chọn kiểu skeleton hiện ngay khi bấm link, trước khi máy chủ trả về trang mới
 * (loading.tsx chỉ hiện tức thì khi route đã prefetch xong; ở `next dev` hoặc mạng chậm thì không).
 */
export type RouteSkeletonKind = "dashboard" | "list" | "detail" | "form" | "report";

/** Đường dẫn (không gồm query) → kiểu skeleton. */
export function skeletonKindFor(pathname: string): RouteSkeletonKind {
  const parts = pathname.split("?")[0].split("/").filter(Boolean);
  if (parts.length === 0) return "dashboard";
  const [head] = parts;
  const last = parts[parts.length - 1];
  if (head === "reports") return "report";
  if (last === "new" || last === "edit" || head === "settings" || (head === "payments" && last === "new")) return "form";
  // Trang con tĩnh dạng danh sách (không phải /[id]).
  if (last === "shopping" || head === "admin") return "list";
  if (parts.length >= 2) return "detail";
  return "list";
}

/**
 * Click vào thẻ <a> này có phải điều hướng nội bộ (client-side) tới URL khác URL hiện tại không.
 * Bỏ qua: tab mới / phím bổ trợ, tải file (download, route xuất file), khác origin, chỉ đổi #hash.
 */
export function isInternalNavigation(
  anchor: { href: string; target: string; hasDownload: boolean },
  current: { href: string; origin: string },
  event: { button: number; metaKey: boolean; ctrlKey: boolean; shiftKey: boolean; altKey: boolean; defaultPrevented: boolean },
): boolean {
  if (event.defaultPrevented || event.button !== 0) return false;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return false;
  if (anchor.hasDownload || (anchor.target && anchor.target !== "_self")) return false;
  let to: URL;
  let from: URL;
  try {
    to = new URL(anchor.href, current.href);
    from = new URL(current.href);
  } catch {
    return false;
  }
  if (to.origin !== current.origin) return false;
  if (/\/(export|template)$/.test(to.pathname) || to.pathname.startsWith("/api/")) return false;
  return normalizePath(to.pathname) !== normalizePath(from.pathname) || to.search.replace(/^\?$/, "") !== from.search;
}

/** Bỏ dấu "/" cuối (trừ trang gốc) để "/orders/" và "/orders" là một. */
export function normalizePath(pathname: string): string {
  return pathname.length > 1 ? pathname.replace(/\/+$/, "") || "/" : pathname;
}

/**
 * Có thay cả trang bằng skeleton không: chỉ khi sang trang khác (đổi pathname).
 * Chỉ đổi query (phân trang, bộ lọc, tab) thì giữ khung trang, chỉ chạy thanh tiến trình.
 */
export function isPageChange(targetHref: string, currentHref: string): boolean {
  try {
    const to = new URL(targetHref, currentHref);
    const from = new URL(currentHref);
    return normalizePath(to.pathname) !== normalizePath(from.pathname);
  } catch {
    return false;
  }
}
