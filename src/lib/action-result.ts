import { DEFAULT_LOCALE, type Locale } from "@/i18n/config";
import { hasErrorTranslation, translateError } from "@/i18n/error-catalog";
import { MESSAGES } from "@/i18n/messages";
import { createTranslator } from "@/i18n/translate";

export type ActionResult<T = void> =
  | { ok: true; data: T; message?: string }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

type ErrLike = { code?: unknown; message?: unknown; name?: unknown };

/** Ngôn ngữ của request; ngoài request (test, script) thì mặc định. Nạp động vì @/i18n/server chỉ chạy trên server. */
async function requestLocale(): Promise<Locale> {
  try {
    const { getLocale } = await import("@/i18n/server");
    return await getLocale();
  } catch {
    return DEFAULT_LOCALE;
  }
}

/** Ràng buộc CHECK người dùng hay gặp → câu nói rõ phải sửa gì. */
const CHECK_MESSAGES: Record<string, "common.ruleVariantRequired" | "common.ruleAcceptedFirst" | "common.rulePriceRequired"> = {
  order_items_variant_required: "common.ruleVariantRequired",
  order_items_accepted_before_delivery: "common.ruleAcceptedFirst",
  order_items_price_when_quoted: "common.rulePriceRequired",
};

/**
 * Map lỗi sang câu thân thiện theo ngôn ngữ.
 * - PermissionError / 42501: thiếu quyền.
 * - P0001 (UserError, raise exception trong RPC): dịch qua error-catalog; không có thì giữ nguyên.
 * - 23505 trùng, 23503 khoá ngoại, 23502 thiếu bắt buộc, 23514 vi phạm ràng buộc.
 */
export function describeError(e: unknown, locale: Locale): string {
  const t = createTranslator(MESSAGES[locale], MESSAGES.vi);
  if (e == null || typeof e !== "object") return typeof e === "string" && e ? e : t("common.errorGeneric");
  const err = e as ErrLike;
  const code = typeof err.code === "string" ? err.code : "";
  const message = typeof err.message === "string" ? err.message : "";
  if (err.name === "PermissionError") return t("common.errorPermission");
  switch (code) {
    case "42501":
      // Câu cụ thể của RPC ("Bạn không có quyền báo giá…") rõ hơn câu chung.
      return hasErrorTranslation(message) ? translateError(message, locale) : t("common.errorPermission");
    case "P0001":
      return message ? translateError(message, locale) : t("common.errorGeneric");
    case "23505":
      return t("common.errorDuplicate");
    case "23503":
      return t("common.errorReference");
    case "23502":
      return t("common.errorMissing");
    case "23514": {
      const key = CHECK_MESSAGES[/check constraint "([^"]+)"/.exec(message)?.[1] ?? ""];
      return t(key ?? "common.errorRule");
    }
    default:
      break;
  }
  if (code.startsWith("23")) return t("common.errorInvalid");
  return t("common.errorGeneric");
}

/** describeError theo ngôn ngữ của request (Server Action). */
export async function toActionError(e: unknown): Promise<string> {
  return describeError(e, await requestLocale());
}

/** Bọc try/catch: trả ActionResult, không ném lỗi (trừ redirect/notFound của Next, được ném lại). */
export async function runAction<T = void>(
  fn: () => Promise<T> | T,
  message?: string,
): Promise<ActionResult<T>> {
  try {
    const data = await fn();
    return message ? { ok: true, data, message } : { ok: true, data };
  } catch (e) {
    const digest = (e as { digest?: unknown } | null)?.digest;
    if (typeof digest === "string" && digest.startsWith("NEXT_")) throw e;
    return { ok: false, error: await toActionError(e) };
  }
}

/** Chuyển ZodError thành ActionResult lỗi (thông báo đầu tiên + lỗi theo field). */
export async function zodFail(error: {
  issues: readonly { path: readonly PropertyKey[]; message: string }[];
}): Promise<{ ok: false; error: string; fieldErrors: Record<string, string> }> {
  const locale = await requestLocale();
  const fieldErrors: Record<string, string> = {};
  for (const i of error.issues) {
    const key = i.path.map(String).join(".");
    if (!(key in fieldErrors)) fieldErrors[key] = translateError(i.message, locale);
  }
  const first = error.issues[0]?.message;
  return {
    ok: false,
    error: first ? translateError(first, locale) : createTranslator(MESSAGES[locale])("common.errorInvalid"),
    fieldErrors,
  };
}
