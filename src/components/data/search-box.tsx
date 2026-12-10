"use client";

import { Search, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useT } from "@/i18n/client";
import { cn } from "@/lib/utils";
import { BarcodeScanButton } from "./barcode-scanner";

/**
 * Ô tìm kiếm: debounce rồi `router.replace` với `?q=`, giữ các param khác, reset `page`.
 * Đọc URL hiện tại lúc gõ (không dùng useSearchParams nên không bắt buộc bọc Suspense).
 * `defaultValue` = q hiện tại do Server Component truyền xuống.
 */
export function SearchBox({
  defaultValue = "",
  paramName = "q",
  placeholder,
  label,
  delay = 350,
  scan = false,
  className,
}: {
  defaultValue?: string;
  paramName?: string;
  placeholder?: string;
  label?: string;
  delay?: number;
  /** Thêm nút quét mã vạch: quét xong thì tìm theo mã đó. */
  scan?: boolean;
  className?: string;
}) {
  const t = useT();
  const router = useRouter();
  const [value, setValue] = useState(defaultValue);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  function push(next: string) {
    const usp = new URLSearchParams(window.location.search);
    const trimmed = next.trim();
    if (trimmed) usp.set(paramName, trimmed);
    else usp.delete(paramName);
    usp.delete("page");
    const qs = usp.toString();
    router.replace(qs ? `${window.location.pathname}?${qs}` : window.location.pathname, { scroll: false });
  }

  function onChange(next: string) {
    setValue(next);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => push(next), delay);
  }

  const form = (
    <form
      role="search"
      className={cn("relative w-full sm:max-w-sm", scan && "flex-1", className)}
      onSubmit={(e) => {
        e.preventDefault();
        if (timer.current) clearTimeout(timer.current);
        push(value);
      }}
    >
      <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted" />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder ?? t("ui.searchPlaceholder")}
        aria-label={label ?? t("common.search")}
        autoComplete="off"
        className="h-11 w-full rounded-md border border-line-strong bg-card pr-10 pl-9 text-base text-ink placeholder:text-ink-muted/70 transition-colors hover:border-ink-muted/60 focus-visible:border-primary focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary/30 sm:text-sm lg:h-10 [&::-webkit-search-cancel-button]:hidden"
      />
      {value ? (
        <button
          type="button"
          aria-label={t("ui.clearSearch")}
          onClick={() => {
            setValue("");
            if (timer.current) clearTimeout(timer.current);
            push("");
          }}
          className="absolute top-1/2 right-0.5 inline-flex size-10 -translate-y-1/2 items-center justify-center rounded-md text-ink-muted hover:text-ink"
        >
          <X aria-hidden="true" className="size-4" />
        </button>
      ) : null}
    </form>
  );
  if (!scan) return form;
  return (
    <div className="flex w-full gap-2 sm:w-96">
      {form}
      <BarcodeScanButton
        onScan={(code) => {
          if (timer.current) clearTimeout(timer.current);
          setValue(code);
          push(code);
        }}
      />
    </div>
  );
}
