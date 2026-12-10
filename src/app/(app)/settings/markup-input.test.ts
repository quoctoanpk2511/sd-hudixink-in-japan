import { describe, expect, it } from "vitest";
import { markupSchema, toMarkupEntries } from "./markup-input";

const parse = (o: Record<string, string>) => markupSchema.safeParse({ defaultMarkupPct: "20", retail: "", wholesale: "", family: "", ...o });

describe("markupSchema", () => {
  it("nhóm để trống lưu thành chuỗi rỗng, nhận dấu phẩy thập phân và 0%", () => {
    const r = parse({ wholesale: "12,5", family: "0" });
    expect(r.success && Object.fromEntries(toMarkupEntries(r.data).map((e) => [e.key, e.value]))).toEqual({
      default_markup_pct: 20,
      markup_pct_retail: "",
      markup_pct_wholesale: 12.5,
      markup_pct_family: 0,
    });
  });
  it("từ chối mặc định trống, số âm, chữ, quá 500", () => {
    const bad: Record<string, string>[] = [{ defaultMarkupPct: "" }, { retail: "-1" }, { family: "abc" }, { wholesale: "501" }];
    for (const o of bad) expect(parse(o).success).toBe(false);
  });
});
