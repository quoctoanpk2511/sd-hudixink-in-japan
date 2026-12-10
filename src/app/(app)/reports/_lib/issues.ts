import type { Messages } from "@/i18n/messages";
import type { Translator } from "@/i18n/translate";

/** Thứ tự hiển thị cố định. */
export const ISSUE_ORDER: readonly string[] = [
  "no_variant",
  "no_cost",
  "no_price",
  "not_accepted",
  "no_actual_shipping",
  "no_actual_packing",
  "needs_review",
];

/** Các vấn đề dựa trên dữ liệu chi phí: không đáng tin khi người xem không có quyền xem giá vốn (RLS làm chúng NULL). */
export const COST_ISSUES: readonly string[] = ["no_cost", "no_actual_shipping", "no_actual_packing"];

/** Nhãn theo ngôn ngữ; mã lạ giữ nguyên. */
export function issueLabel(code: string, t: Translator<Messages>): string {
  return ISSUE_ORDER.includes(code) ? t(`reports.issue.${code}` as "reports.issue.no_cost") : code;
}

/** Bỏ các vấn đề chi phí nếu người xem không có quyền xem giá vốn; sắp theo ISSUE_ORDER. */
export function visibleIssues(issues: readonly string[] | null | undefined, viewer: { canViewCost: boolean }): string[] {
  const list = (issues ?? []).filter((c) => viewer.canViewCost || !COST_ISSUES.includes(c));
  return list.sort((a, b) => rank(a) - rank(b));
}

function rank(code: string) {
  const i = ISSUE_ORDER.indexOf(code);
  return i === -1 ? ISSUE_ORDER.length : i;
}

/** Đếm số dòng theo từng loại vấn đề (đã lọc theo quyền), theo ISSUE_ORDER; bỏ loại có 0 dòng. */
export function countIssues(
  rows: readonly { issues: readonly string[] | null }[],
  viewer: { canViewCost: boolean },
): { code: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const r of rows) {
    for (const c of visibleIssues(r.issues, viewer)) counts.set(c, (counts.get(c) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort(([a], [b]) => rank(a) - rank(b))
    .map(([code, count]) => ({ code, count }));
}
