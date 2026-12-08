export type QueryParams = Record<string, string | undefined | null>;

/**
 * Ghép URL từ đường dẫn + query hiện có + thay đổi. Giá trị undefined/null/"" bị bỏ.
 * Thứ tự key giữ nguyên theo `current` rồi tới key mới.
 */
export function buildHref(basePath: string, current: QueryParams, changes: QueryParams = {}): string {
  const merged: QueryParams = { ...current };
  for (const [k, v] of Object.entries(changes)) merged[k] = v;
  const usp = new URLSearchParams();
  for (const [k, v] of Object.entries(merged)) {
    if (v !== undefined && v !== null && v !== "") usp.set(k, v);
  }
  const qs = usp.toString();
  return qs ? `${basePath}?${qs}` : basePath;
}
