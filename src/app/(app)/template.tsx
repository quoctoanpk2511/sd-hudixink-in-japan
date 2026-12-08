import type { ReactNode } from "react";

/** Template được remount khi đổi route: chạy hiệu ứng vào nhẹ (tắt khi prefers-reduced-motion). */
export default function Template({ children }: { children: ReactNode }) {
  return <div className="animate-page-enter">{children}</div>;
}
