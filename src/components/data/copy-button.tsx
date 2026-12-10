"use client";

import { Check, Copy } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useT } from "@/i18n/client";
import { Button, type ButtonProps } from "@/components/ui/button";

/** Sao chép `text` vào clipboard, hiện "Đã sao chép" ~2 giây (có aria-live). */
export function CopyButton({
  text,
  label,
  copiedLabel,
  variant = "outline",
  size = "md",
  ...props
}: Omit<ButtonProps, "onClick" | "children"> & { text: string; label?: string; copiedLabel?: string }) {
  const t = useT();
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setState("copied");
    } catch {
      setState("failed");
    }
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setState("idle"), 2000);
  }

  return (
    <Button variant={variant} size={size} onClick={copy} {...props}>
      {state === "copied" ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
      <span aria-live="polite">
        {state === "copied" ? (copiedLabel ?? t("ui.copied")) : state === "failed" ? t("ui.copyFailed") : (label ?? t("ui.copy"))}
      </span>
    </Button>
  );
}
