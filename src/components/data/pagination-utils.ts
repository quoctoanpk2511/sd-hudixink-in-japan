export type PageItem = number | "gap";

export function pageCount(total: number, pageSize: number): number {
  if (pageSize <= 0) return 1;
  return Math.max(1, Math.ceil(total / pageSize));
}

/** Ép số trang về khoảng hợp lệ 1..pages (NaN -> 1). */
export function clampPage(page: number, pages: number): number {
  if (!Number.isFinite(page)) return 1;
  return Math.min(Math.max(1, Math.trunc(page)), Math.max(1, pages));
}

/** Parse ?page= (chuỗi tuỳ ý) thành số trang >= 1. */
export function parsePage(raw: string | string[] | undefined): number {
  const s = Array.isArray(raw) ? raw[0] : raw;
  const n = Number(s);
  return Number.isFinite(n) && n >= 1 ? Math.trunc(n) : 1;
}

/** Danh sách nút trang rút gọn: luôn có trang đầu/cuối, `siblings` trang mỗi bên trang hiện tại. */
export function pageWindow(current: number, pages: number, siblings = 1): PageItem[] {
  if (pages <= 1) return [1];
  const keep = new Set<number>([1, pages]);
  for (let p = current - siblings; p <= current + siblings; p++) if (p >= 1 && p <= pages) keep.add(p);
  const sorted = [...keep].sort((a, b) => a - b);
  const out: PageItem[] = [];
  sorted.forEach((p, i) => {
    const prev = sorted[i - 1];
    if (prev !== undefined && p - prev === 2) out.push(prev + 1);
    else if (prev !== undefined && p - prev > 2) out.push("gap");
    out.push(p);
  });
  return out;
}

/** Khoảng bản ghi đang xem: {from, to} (1-based), 0/0 khi rỗng. */
export function pageRange(page: number, pageSize: number, total: number): { from: number; to: number } {
  if (total <= 0) return { from: 0, to: 0 };
  const from = (page - 1) * pageSize + 1;
  return { from, to: Math.min(total, page * pageSize) };
}
