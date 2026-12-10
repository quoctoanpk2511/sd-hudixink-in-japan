"use client";

import { useT } from "@/i18n/client";
import type { Messages } from "@/i18n/messages";

export type LoadingKey = keyof Messages["ui"]["loading"];

/** Chữ "đang tải" cho trình đọc màn hình. */
export function LoadingText({ k }: { k: LoadingKey }) {
  return <>{useT()(`ui.loading.${k}`)}</>;
}
