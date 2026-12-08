/** Chuỗi bất kỳ -> chỉ giữ chữ số (bỏ số 0 đầu thừa). "" nếu không có chữ số. */
export function digitsOnly(raw: string): string {
  const d = raw.replace(/\D/g, "");
  return d.replace(/^0+(?=\d)/, "");
}

/** "1250000" -> "1.250.000". */
export function formatMoneyDigits(digits: string): string {
  return digitsOnly(digits).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

/** "1.250.000" -> 1250000; rỗng -> null. */
export function parseMoney(raw: string): number | null {
  const d = digitsOnly(raw);
  if (d === "") return null;
  const n = Number(d);
  return Number.isSafeInteger(n) ? n : null;
}
