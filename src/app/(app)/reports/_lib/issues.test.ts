import { describe, expect, it } from "vitest";
import { countIssues, issueLabel, visibleIssues } from "./issues";

describe("v_data_quality issues", () => {
  it("nhãn tiếng Việt, mã lạ giữ nguyên", () => {
    expect(issueLabel("no_cost")).toBe("Thiếu giá vốn");
    expect(issueLabel("needs_review")).toBe("Cần xác nhận");
    expect(issueLabel("abc")).toBe("abc");
  });

  it("ẩn vấn đề chi phí khi thiếu quyền xem giá vốn", () => {
    const issues = ["needs_review", "no_cost", "no_variant", "no_actual_shipping"];
    expect(visibleIssues(issues, { canViewCost: true })).toEqual(["no_variant", "no_cost", "no_actual_shipping", "needs_review"]);
    expect(visibleIssues(issues, { canViewCost: false })).toEqual(["no_variant", "needs_review"]);
    expect(visibleIssues(null, { canViewCost: true })).toEqual([]);
  });

  it("countIssues đếm theo loại và bỏ loại 0", () => {
    const rows = [
      { issues: ["no_variant", "needs_review"] },
      { issues: ["no_variant"] },
      { issues: ["no_cost"] },
    ];
    expect(countIssues(rows, { canViewCost: true }).map((c) => [c.code, c.count])).toEqual([
      ["no_variant", 2],
      ["no_cost", 1],
      ["needs_review", 1],
    ]);
    expect(countIssues(rows, { canViewCost: false }).map((c) => c.code)).toEqual(["no_variant", "needs_review"]);
  });
});
