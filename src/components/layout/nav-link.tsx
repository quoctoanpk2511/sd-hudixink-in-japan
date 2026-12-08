"use client";

import Link, { useLinkStatus } from "next/link";
import type { ComponentProps } from "react";
import { useReportNavPending } from "./nav-progress";

/**
 * Phải là con của <Link> để useLinkStatus hoạt động.
 * Ô cố định, chỉ đổi opacity: không làm xô lệch bố cục.
 */
function PendingMarker({ spinnerClassName }: { spinnerClassName: string }) {
  const { pending } = useLinkStatus();
  useReportNavPending(pending);
  return (
    <>
      <span
        aria-hidden="true"
        data-pending={pending ? "true" : "false"}
        className="pointer-events-none absolute inset-0 rounded-[inherit] bg-current opacity-0 transition-opacity duration-150 data-[pending=true]:animate-pulse data-[pending=true]:opacity-10"
      />
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute size-3.5 rounded-full border-2 border-current border-t-transparent transition-opacity duration-150 ${pending ? "animate-spin opacity-70" : "opacity-0"} ${spinnerClassName}`}
      />
    </>
  );
}

type NavLinkProps = ComponentProps<typeof Link> & {
  /** Vị trí vòng xoay nhỏ (class Tailwind định vị tuyệt đối). */
  spinnerClassName?: string;
};

/** next/link + trạng thái chờ (làm mờ nhẹ, vòng xoay, và đẩy lên thanh tiến trình toàn cục). */
export function NavLink({ children, spinnerClassName = "top-1.5 right-2", ...props }: NavLinkProps) {
  return (
    <Link {...props}>
      {children}
      <PendingMarker spinnerClassName={spinnerClassName} />
    </Link>
  );
}
