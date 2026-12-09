"use client";

import { Languages, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { setLocaleAction } from "@/i18n/actions";
import { useLocale, useT } from "@/i18n/client";
import { LOCALES } from "@/i18n/config";
import { cn } from "@/lib/utils";

/**
 * Nút đổi ngôn ngữ gọn: một nút hiện mã ngôn ngữ đang dùng (VI / EN), bấm để chuyển sang ngôn ngữ kia.
 * Đổi xong làm mới trang để Server Component render lại theo ngôn ngữ mới.
 */
export function LanguageSwitch({ className, tone = "light" }: { className?: string; tone?: "light" | "dark" }) {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const [pending, start] = useTransition();
  const next = LOCALES.find((l) => l !== locale) ?? locale;

  return (
    <button
      type="button"
      disabled={pending}
      onClick={() =>
        start(async () => {
          await setLocaleAction(next);
          router.refresh();
        })
      }
      aria-label={`${t("language.switchTo")}: ${t(`language.${next}`)}`}
      title={`${t("language.switchTo")}: ${t(`language.${next}`)}`}
      className={cn(
        "inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-md px-2 text-xs font-semibold uppercase transition-colors lg:min-h-8 lg:min-w-0",
        tone === "dark"
          ? "text-sidebar-muted hover:bg-white/10 hover:text-white focus-visible:outline-white/70"
          : "text-ink-muted hover:bg-surface hover:text-ink",
        className,
      )}
    >
      {pending ? (
        <Loader2 aria-hidden="true" className="size-3.5 animate-spin" />
      ) : (
        <Languages aria-hidden="true" className="size-3.5" />
      )}
      {locale}
    </button>
  );
}
