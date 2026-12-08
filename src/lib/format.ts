const NBSP = " ";

function groupThousands(n: number, sep: string): string {
  return String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, sep);
}

/** 1250000 -> "1.250.000 ₫" (dấu chấm ngăn nghìn, NBSP trước ₫). null -> "—". */
export function formatVND(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return "—";
  const r = Math.round(value);
  return `${r < 0 ? "-" : ""}${groupThousands(r, ".")}${NBSP}₫`;
}

/** 1980 -> "¥1,980". */
export function formatJPY(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return "—";
  const r = Math.round(value);
  return `${r < 0 ? "-" : ""}¥${groupThousands(r, ",")}`;
}

/** Date | ISO string -> dd/MM/yyyy (theo giờ địa phương; chuỗi yyyy-MM-dd không bị lệch múi giờ). */
export function formatDate(value: Date | string | null | undefined): string {
  if (value == null) return "—";
  let d: Date;
  if (typeof value === "string") {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    d = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(value);
  } else d = value;
  if (Number.isNaN(d.getTime())) return "—";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`;
}

/** Tỷ lệ 0..1 -> "25,0%" (dấu phẩy thập phân kiểu VN). */
export function formatPercent(ratio: number | null | undefined, digits = 1): string {
  if (ratio == null || Number.isNaN(ratio)) return "—";
  return `${(ratio * 100).toFixed(digits).replace(".", ",")}%`;
}
