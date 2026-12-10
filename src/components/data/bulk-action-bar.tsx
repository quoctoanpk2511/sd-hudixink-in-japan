"use client";

import { X } from "lucide-react";
import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { useT } from "@/i18n/client";

function selector(name: string, formId?: string) {
  return `input[type="checkbox"][name="${name}"]${formId ? `[form="${formId}"]` : ""}`;
}

/**
 * Thanh thao tác hàng loạt. Các checkbox dòng là <input type="checkbox" name={name} value={id} form={formId}>
 * (DataList `selectable` tự tạo). Thanh tự đếm số dòng đã chọn; ẩn khi chưa chọn.
 * Mobile: nổi trên bottom nav; desktop: nổi dưới cùng vùng nội dung.
 * `children` = các nút hành động (vd. <Button type="submit" form={formId} formAction={...}>).
 */
export function BulkActionBar({
  name = "ids",
  formId,
  children,
}: {
  name?: string;
  formId?: string;
  children: ReactNode;
}) {
  const t = useT();
  const [count, setCount] = useState(0);

  useEffect(() => {
    const sel = selector(name, formId);
    const update = () => setCount(document.querySelectorAll(`${sel}:checked`).length);
    document.addEventListener("change", update);
    update();
    return () => document.removeEventListener("change", update);
  }, [name, formId]);

  function clear() {
    document.querySelectorAll<HTMLInputElement>(selector(name, formId)).forEach((el) => {
      el.checked = false;
    });
    document.querySelectorAll<HTMLInputElement>(`input[data-select-all="${name}"]`).forEach((el) => {
      el.checked = false;
      el.indeterminate = false;
    });
    setCount(0);
  }

  if (count === 0) return null;
  return (
    <div
      role="region"
      aria-label={t("ui.bulkActions")}
      className="animate-sheet-up fixed inset-x-3 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-30 flex flex-wrap items-center gap-2 rounded-xl border border-line-strong bg-card p-2 pl-4 shadow-pop lg:inset-x-auto lg:bottom-6 lg:left-1/2 lg:-translate-x-1/2"
    >
      <p className="mr-auto text-sm font-medium text-ink tabular-nums" aria-live="polite">
        {t("ui.selectedCount", { n: count })}
      </p>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
      <button
        type="button"
        onClick={clear}
        aria-label={t("ui.clearSelection")}
        className="inline-flex size-11 items-center justify-center rounded-md text-ink-muted hover:bg-surface hover:text-ink"
      >
        <X aria-hidden="true" className="size-4" />
      </button>
    </div>
  );
}

/** Checkbox "chọn tất cả" cho các dòng cùng `name`/`formId`; hỗ trợ trạng thái indeterminate. */
export function SelectAllCheckbox({ name = "ids", formId, label }: { name?: string; formId?: string; label?: string }) {
  const t = useT();
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const sel = selector(name, formId);
    const sync = () => {
      const all = document.querySelectorAll<HTMLInputElement>(sel);
      const checked = [...all].filter((el) => el.checked).length;
      if (!ref.current) return;
      ref.current.checked = all.length > 0 && checked === all.length;
      ref.current.indeterminate = checked > 0 && checked < all.length;
    };
    document.addEventListener("change", sync);
    sync();
    return () => document.removeEventListener("change", sync);
  }, [name, formId]);

  return (
    <Checkbox
      ref={ref}
      data-select-all={name}
      aria-label={label ?? t("ui.selectAll")}
      className="min-h-0"
      onChange={(e) => {
        const on = e.currentTarget.checked;
        document.querySelectorAll<HTMLInputElement>(selector(name, formId)).forEach((el) => {
          if (el.checked !== on) {
            el.checked = on;
          }
        });
        document.dispatchEvent(new Event("change"));
      }}
    />
  );
}

/** Checkbox chọn một dòng (nhãn theo ngôn ngữ). */
export function RowCheckbox(props: Omit<ComponentProps<typeof Checkbox>, "aria-label">) {
  const t = useT();
  return <Checkbox aria-label={t("ui.selectRow")} {...props} />;
}
