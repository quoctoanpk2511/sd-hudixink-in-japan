export type ActionResult<T = void> =
  | { ok: true; data: T; message?: string }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

const GENERIC = "Đã xảy ra lỗi, vui lòng thử lại.";

type ErrLike = { code?: unknown; message?: unknown; name?: unknown };

/**
 * Map lỗi sang tiếng Việt thân thiện.
 * - PermissionError / 42501: thiếu quyền.
 * - P0001 (raise exception trong RPC): message đã là tiếng Việt, giữ nguyên.
 * - 23505 trùng, 23503 khoá ngoại, 23502 thiếu bắt buộc, 23514 vi phạm ràng buộc.
 */
export function toActionError(e: unknown): string {
  if (e == null || typeof e !== "object") return typeof e === "string" && e ? e : GENERIC;
  const err = e as ErrLike;
  const code = typeof err.code === "string" ? err.code : "";
  const message = typeof err.message === "string" ? err.message : "";
  if (err.name === "PermissionError") return message || "Bạn không có quyền thực hiện thao tác này.";
  switch (code) {
    case "42501":
      return "Bạn không có quyền thực hiện thao tác này.";
    case "P0001":
      return message || GENERIC;
    case "23505":
      return "Dữ liệu bị trùng với bản ghi đã có.";
    case "23503":
      return "Dữ liệu liên quan không tồn tại hoặc đang được sử dụng.";
    case "23502":
      return "Thiếu thông tin bắt buộc.";
    case "23514":
      return "Dữ liệu không hợp lệ so với quy tắc của hệ thống.";
    default:
      break;
  }
  if (code.startsWith("23")) return "Dữ liệu không hợp lệ.";
  return GENERIC;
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
    return { ok: false, error: toActionError(e) };
  }
}

/** Chuyển ZodError thành ActionResult lỗi (thông báo đầu tiên + lỗi theo field). */
export function zodFail(error: {
  issues: readonly { path: readonly PropertyKey[]; message: string }[];
}): { ok: false; error: string; fieldErrors: Record<string, string> } {
  const fieldErrors: Record<string, string> = {};
  for (const i of error.issues) {
    const key = i.path.map(String).join(".");
    if (!(key in fieldErrors)) fieldErrors[key] = i.message;
  }
  return { ok: false, error: error.issues[0]?.message ?? "Dữ liệu không hợp lệ", fieldErrors };
}
