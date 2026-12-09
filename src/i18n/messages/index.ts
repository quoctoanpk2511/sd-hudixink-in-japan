import type { Locale } from "../config";
import { en } from "./en";
import { vi, type Messages } from "./vi";

export type { Messages };

/** Bản EN có cùng hình dạng (MessageTree) nên ép kiểu về Messages là an toàn cho việc tra khoá. */
export const MESSAGES: Record<Locale, Messages> = { vi, en: en as Messages };
