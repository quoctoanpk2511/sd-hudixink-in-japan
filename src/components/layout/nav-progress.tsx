"use client";

import { useEffect, useId, useState, useSyncExternalStore } from "react";

/**
 * Store nhỏ: các NavLink báo "đang chờ điều hướng" vào đây,
 * một thanh tiến trình duy nhất trong app shell đọc ra.
 */
const pendingIds = new Set<string>();
const listeners = new Set<() => void>();
/**
 * Lần bấm link gần nhất còn đang chờ (mọi link nội bộ, không chỉ menu).
 * `pageChange`: sang trang khác (đổi pathname) → thay nội dung bằng skeleton; chỉ đổi query → chỉ thanh tiến trình.
 */
export type NavTarget = { href: string; pageChange: boolean };
let clickTarget: NavTarget | null = null;

function emit() {
  listeners.forEach((l) => l());
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
const getSnapshot = () => pendingIds.size > 0 || clickTarget !== null;
const getServerSnapshot = () => false;
const getTarget = () => clickTarget;
const getServerTarget = () => null;

/** Bắt đầu chờ điều hướng (gọi từ trình nghe click toàn cục). */
export function startNavPending(target: NavTarget) {
  clickTarget = target;
  emit();
}

/** Đọc đích đang chờ ngoài render (trong effect / handler). */
export function peekNavTarget(): NavTarget | null {
  return clickTarget;
}

/** Kết thúc chờ: URL đã đổi, quay lui / tiến, hoặc quá thời gian. */
export function endNavPending() {
  if (clickTarget === null) return;
  clickTarget = null;
  emit();
}

/** Có đang chờ điều hướng không (menu hoặc link bất kỳ). */
export function useNavPending() {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

/** Đích đang chờ (null nếu không có lần bấm link nào đang chờ). */
export function useNavTarget() {
  return useSyncExternalStore(subscribe, getTarget, getServerTarget);
}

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
  const pending = useNavPending();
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
