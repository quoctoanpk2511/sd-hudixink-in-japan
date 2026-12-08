/**
 * Logic thuần dùng chung cho các module dữ liệu gốc (sản phẩm, khách hàng, người bán, vận chuyển):
 * chuyển FormData -> object cho zod, chuẩn hoá bí danh, làm sạch từ khoá tìm kiếm.
 */

export type FormToObjectOptions = {
  /** Field có thể có nhiều giá trị (checkbox nhóm) -> luôn trả mảng. */
  arrays?: readonly string[];
  /** Field checkbox -> luôn trả boolean (vắng mặt = false), tránh `.default(true)` của zod ăn mất giá trị bỏ chọn. */
  bools?: readonly string[];
};

type FormLike = { getAll(name: string): FormDataEntryValue[]; keys(): Iterable<string> };

export function formToObject(fd: FormLike, opts: FormToObjectOptions = {}): Record<string, unknown> {
  const arrays = new Set(opts.arrays ?? []);
  const bools = new Set(opts.bools ?? []);
  const out: Record<string, unknown> = {};
  for (const key of new Set(fd.keys())) {
    const values = fd.getAll(key).filter((v): v is string => typeof v === "string");
    if (arrays.has(key)) out[key] = values;
    else if (bools.has(key)) out[key] = values.some((v) => v === "on" || v === "true" || v === "1");
    else out[key] = values[values.length - 1] ?? "";
  }
  for (const key of arrays) if (!(key in out)) out[key] = [];
  for (const key of bools) if (!(key in out)) out[key] = false;
  return out;
}

/** Bí danh: chữ thường, bỏ khoảng trắng thừa (khớp ràng buộc `alias = lower(btrim(alias))` trong DB). */
export function normalizeAlias(raw: string): string {
  return raw.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();
}

/**
 * Từ khoá tìm kiếm an toàn để ghép vào bộ lọc PostgREST `.or()` / `ilike`:
 * bỏ các ký tự đặc biệt (dấu phẩy, ngoặc, % _ \ * ") và khoảng trắng thừa.
 */
export function sanitizeSearch(raw: string | null | undefined, maxLength = 100): string {
  if (!raw) return "";
  return raw
    .replace(/[,()%_\*"'`;:]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

/** Lấy giá trị đầu tiên của search param (có thể là mảng). */
export function firstParam(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}
