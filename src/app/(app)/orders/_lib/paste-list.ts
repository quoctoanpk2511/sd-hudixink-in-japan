/**
 * Tách danh sách khách dán từ tin nhắn (Zalo / Messenger) thành từng dòng hàng.
 * Logic thuần, không đụng DB: test bằng Vitest.
 *
 * Mỗi dòng: bỏ ký hiệu đầu dòng ("-", "•", "1.", "2)"...), bỏ emoji, tách số lượng
 * ("x2", "2x", "×2", "sl 2", "2 hộp", "- 2", "(2)", "2 Curel...") ra khỏi lời khách.
 * Số đứng cuối không có dấu hiệu số lượng ("màu 99", "SPF 50", "Curel 150") được giữ nguyên.
 */
import type { Messages } from "@/i18n/messages";
import type { Translator } from "@/i18n/translate";

export type PastedLine = {
  /** Lời khách sau khi bỏ ký hiệu đầu dòng và phần số lượng. */
  text: string;
  qty: number;
};

export const MAX_PASTE_LINES = 100;
export const MAX_PASTE_CHARS = 20_000;
const MAX_TEXT = 500;
const MAX_QTY = 999;

/** Đơn vị đếm hay gặp (có dấu và không dấu). Không gồm "bộ"/"set" vì thường là một phần tên hàng. */
const UNIT =
  "(?:hộp|hop|cái|cai|chai|tuýp|tuyp|tube|lọ|lo|gói|goi|hũ|hủ|hu|túi|tui|cây|cay|thỏi|thoi|bịch|bich|miếng|mieng|vỉ|vi|lốc|loc|lon|pcs|pc|sp|món|mon)";

/** Đơn vị đo: số đứng trước những chữ này không phải số lượng ("2 in 1", "50 ml"). */
const MEASURE = /^(?:ml|l|g|gr|gam|kg|mg|oz|in|viên|vien|v|%|spf|màu|mau|ngày|ngay|tháng|thang)\b/i;

const BULLET = /^\s*(?:[-–—•·●○◦▪▫►>*+]+|\d{1,3}\s*[.)/](?=\s|$)|[a-zA-Z][.)](?=\s))\s*/u;
const EMOJI = /[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu;
const TIME_ONLY = /^\d{1,2}:\d{2}(?::\d{2})?(?:\s*(?:am|pm|sa|ch))?$/i;

function validQty(n: number): boolean {
  return Number.isInteger(n) && n >= 1 && n <= MAX_QTY;
}

function tidy(s: string): string {
  return s
    .replace(/\s+/g, " ")
    .replace(/^[\s,;:.\-–—=]+|[\s,;:\-–—=]+$/g, "")
    .trim();
}

/**
 * Lấy số lượng khỏi một dòng (đã bỏ ký hiệu đầu dòng). Thứ tự ưu tiên: dấu hiệu rõ nhất trước.
 * Trả về text còn lại và qty (mặc định 1).
 */
export function extractQty(line: string): PastedLine {
  const s = line.trim();
  const rules: RegExp[] = [
    // "sl 2", "SL: 2", "số lượng 2"
    new RegExp(`(?:^|\\s)(?:sl|s\\.l|số lượng|so luong)\\s*[:=.]?\\s*(\\d{1,3})(?:\\s*${UNIT})?(?=\\s|$|[,.;)])`, "iu"),
    // "x2", "x 2", "×2", "x2 hộp"
    new RegExp(`(?:^|\\s)[x×]\\s?(\\d{1,3})(?:\\s*${UNIT})?(?=\\s|$|[,.;)])`, "iu"),
    // "2x", "2 x" (đứng riêng)
    /(?:^|\s)(\d{1,3})\s?[x×](?=\s|$|[,.;)])/iu,
    // "2 hộp", "3 chai"
    new RegExp(`(?:^|\\s)(\\d{1,3})\\s*${UNIT}(?=\\s|$|[,.;)])`, "iu"),
    // "(2)" ở cuối
    /\(\s*(\d{1,3})\s*\)\s*$/u,
    // "Curel - 2", "Curel: 2", "Curel = 2" ở cuối
    /(?:\s[-–—=]|:)\s*(\d{1,3})\s*$/u,
  ];
  for (const re of rules) {
    const m = re.exec(s);
    if (!m) continue;
    const qty = Number(m[1]);
    if (!validQty(qty)) continue;
    const text = tidy(s.slice(0, m.index) + " " + s.slice(m.index + m[0].length));
    if (text) return { text, qty };
  }
  // "2 Curel sữa rửa mặt": số nhỏ đứng đầu, sau đó là chữ và không phải đơn vị đo.
  const lead = /^(\d{1,2})\s+(?=\p{L})/u.exec(s);
  if (lead) {
    const rest = s.slice(lead[0].length);
    const qty = Number(lead[1]);
    if (validQty(qty) && !MEASURE.test(rest)) {
      const text = tidy(rest);
      if (text) return { text, qty };
    }
  }
  return { text: tidy(s), qty: 1 };
}

/** Dòng chỉ là lời chào / tiêu đề / giờ gửi: bỏ qua. */
function isNoise(line: string): boolean {
  if (!/\p{L}|\d/u.test(line)) return true;
  if (TIME_ONLY.test(line)) return true;
  // "Chị đặt giúp em:" , "Đơn của Xuân:" — tiêu đề kết thúc bằng dấu hai chấm.
  if (/:\s*$/.test(line)) return true;
  return false;
}

/**
 * Tách văn bản dán vào thành các dòng hàng. Tách theo xuống dòng và dấu chấm phẩy.
 * `truncated` = true khi có hơn MAX_PASTE_LINES dòng (chỉ lấy MAX_PASTE_LINES dòng đầu).
 */
export function parsePastedList(input: string): { lines: PastedLine[]; truncated: boolean } {
  const raw = (input ?? "").slice(0, MAX_PASTE_CHARS).replace(EMOJI, " ");
  const lines: PastedLine[] = [];
  let truncated = false;
  for (const piece of raw.split(/\r?\n|;/)) {
    const stripped = piece.replace(BULLET, "").replace(/\s+/g, " ").trim();
    if (!stripped || isNoise(stripped)) continue;
    const parsed = extractQty(stripped);
    if (!parsed.text || !/\p{L}/u.test(parsed.text)) continue;
    if (lines.length >= MAX_PASTE_LINES) {
      truncated = true;
      break;
    }
    lines.push({ text: parsed.text.slice(0, MAX_TEXT), qty: parsed.qty });
  }
  return { lines, truncated };
}

/** Điểm search_variants tối thiểu để tự khớp (cùng ngưỡng với nhập Excel). */
export const AUTO_MATCH_SCORE = 0.8;
/** Hai gợi ý cùng đạt ngưỡng mà chênh nhau ít hơn mức này thì coi là mơ hồ (ví dụ Curel 150ml / 300ml). */
export const AUTO_MATCH_MARGIN = 0.05;

/**
 * Chọn SKU tự khớp: gợi ý đầu đạt ngưỡng và bỏ xa gợi ý thứ hai.
 * Mơ hồ (nhiều SKU gần bằng điểm) thì không tự chọn: dòng sẽ là "Cần xác nhận".
 */
export function pickAutoMatch(hits: readonly { variantId: string; score: number }[]): string | null {
  if (hits.length === 0) return null;
  const sorted = [...hits].sort((a, b) => b.score - a.score);
  const [top, second] = sorted;
  if (!top || top.score < AUTO_MATCH_SCORE) return null;
  if (second && second.variantId !== top.variantId && top.score - second.score < AUTO_MATCH_MARGIN) return null;
  return top.variantId;
}

/** Thông báo tóm tắt sau khi tách dòng (theo ngôn ngữ của `t`). */
export function pasteSummary(t: Translator<Messages>, total: number, matched: number, truncated: boolean): string {
  let s =
    matched === total
      ? t("orders.editor.pasteSummaryAll", { total })
      : t("orders.editor.pasteSummaryPartial", { total, matched, rest: total - matched });
  if (truncated) s += ` ${t("orders.editor.pasteTruncated", { max: MAX_PASTE_LINES })}`;
  return s;
}
