"use client";

import { useEffect, useId, useState, useSyncExternalStore } from "react";

/**
 * Store nhỏ: các NavLink báo "đang chờ điều hướng" vào đây,
 * một thanh tiến trình duy nhất trong app shell đọc ra.
 */
const pendingIds = new Set<string>();
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((l) => l());
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
const getSnapshot = () => pendingIds.size > 0;
const getServerSnapshot = () => false;

/** Gọi từ NavLink: đăng ký / huỷ trạng thái pending của chính nó. */
export function useReportNavPending(pending: boolean) {
  const id = useId();
  useEffect(() => {
    if (!pending) return;
    pendingIds.add(id);
    emit();
    return () => {
      pendingIds.delete(id);
      emit();
    };
  }, [pending, id]);
}

const SHOW_DELAY_MS = 120;

/** Thanh mảnh 3px trên cùng màn hình; chỉ hiện nếu điều hướng kéo dài quá ~120ms. */
export function NavProgress() {
  const pending = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!pending) {
      // Hoãn một nhịp để thanh kịp chạy nốt rồi mới tắt.
      const t = setTimeout(() => setVisible(false), 0);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => setVisible(true), SHOW_DELAY_MS);
    return () => clearTimeout(t);
  }, [pending]);

  const active = pending && visible;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-[60] h-[3px] overflow-hidden transition-opacity duration-200"
      style={{ opacity: active ? 1 : 0 }}
    >
      {active ? <div className="animate-nav-progress relative h-full w-full origin-left bg-primary after:absolute after:inset-y-0 after:right-0 after:w-16 after:bg-shu after:content-['']" /> : null}
    </div>
  );
}
