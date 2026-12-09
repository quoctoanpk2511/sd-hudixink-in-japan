/**
 * Hàm dịch thuần (dùng chung server / client). Từ điển là object lồng nhau, lá là chuỗi.
 * Biến chèn dạng {name}; thiếu biến thì giữ nguyên "{name}" để dễ phát hiện.
 */

/** Cây từ điển: cùng hình dạng với bản tiếng Việt, mọi lá là string. */
export type MessageTree<T> = { [K in keyof T]: T[K] extends string ? string : MessageTree<T[K]> };

/** Mọi đường dẫn "a.b.c" tới một lá chuỗi. */
export type MessageKey<T> = {
  [K in keyof T & string]: T[K] extends string ? K : `${K}.${MessageKey<T[K]>}`;
}[keyof T & string];

export type TranslateVars = Record<string, string | number>;

export function interpolate(template: string, vars?: TranslateVars): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (m, name: string) => (name in vars ? String(vars[name]) : m));
}

export function lookup(messages: unknown, key: string): string | undefined {
  let node: unknown = messages;
  for (const part of key.split(".")) {
    if (node == null || typeof node !== "object") return undefined;
    node = (node as Record<string, unknown>)[part];
  }
  return typeof node === "string" ? node : undefined;
}

export type Translator<T> = (key: MessageKey<T>, vars?: TranslateVars) => string;

/** Tạo hàm t(). Khoá không có trong từ điển (không thể xảy ra nhờ kiểu) thì trả về chính khoá. */
export function createTranslator<T>(messages: T, fallback?: T): Translator<T> {
  return (key, vars) => interpolate(lookup(messages, key) ?? (fallback ? lookup(fallback, key) : undefined) ?? key, vars);
}

/** Liệt kê mọi khoá lá (dùng trong test để so hai bản dịch). */
export function leafKeys(tree: unknown, prefix = ""): string[] {
  if (tree == null || typeof tree !== "object") return [];
  return Object.entries(tree as Record<string, unknown>).flatMap(([k, v]) => {
    const path = prefix ? `${prefix}.${k}` : k;
    return typeof v === "string" ? [path] : leafKeys(v, path);
  });
}
