import { describe, expect, it } from "vitest";
import { MESSAGES } from "@/i18n/messages";
import { createTranslator } from "@/i18n/translate";
import {
  AUTO_MATCH_SCORE,
  MAX_PASTE_LINES,
  extractQty,
  parsePastedList,
  pasteSummary,
  pickAutoMatch,
} from "./paste-list";

describe("extractQty", () => {
  it.each([
    ["Curel sữa rửa mặt x2", "Curel sữa rửa mặt", 2],
    ["Curel sữa rửa mặt x 3", "Curel sữa rửa mặt", 3],
    ["Curel × 2", "Curel", 2],
    ["2x Pocky matcha", "Pocky matcha", 2],
    ["Kem chống nắng Anessa sl 4", "Kem chống nắng Anessa", 4],
    ["Kem chống nắng Anessa SL: 4", "Kem chống nắng Anessa", 4],
    ["NMN JT Lab 2 hộp", "NMN JT Lab", 2],
    ["NMN JT Lab 2hop", "NMN JT Lab", 2],
    ["3 chai Hada Labo", "Hada Labo", 3],
    ["Elixir kem mắt (2)", "Elixir kem mắt", 2],
    ["Elixir kem mắt - 2", "Elixir kem mắt", 2],
    ["Elixir kem mắt: 2", "Elixir kem mắt", 2],
    ["2 Curel sữa rửa mặt 150ml", "Curel sữa rửa mặt 150ml", 2],
    ["Senka x2 hộp", "Senka", 2],
  ])("%s", (line, text, qty) => {
    expect(extractQty(line)).toEqual({ text, qty });
  });

  it.each([
    "Mascara Majolica màu 99",
    "Kem chống nắng SPF 50",
    "Curel 150",
    "Curel 150ml",
    "2 in 1 sữa rửa mặt",
    "50 ml serum",
  ])("giữ số không phải số lượng: %s", (line) => {
    expect(extractQty(line)).toEqual({ text: line, qty: 1 });
  });

  it("bỏ qua số lượng 0 hoặc quá lớn", () => {
    expect(extractQty("Curel x0")).toEqual({ text: "Curel x0", qty: 1 });
    expect(extractQty("Curel x1000").qty).toBe(1);
  });

  it("không tách số lượng nếu không còn lời khách", () => {
    expect(extractQty("x2")).toEqual({ text: "x2", qty: 1 });
  });
});

describe("parsePastedList", () => {
  it("tách tin nhắn Zalo thường gặp", () => {
    const msg = [
      "Chị ơi em đặt giúp chị:",
      "- Curel sữa rửa mặt 150ml x2",
      "• Majolica mascara màu 99",
      "1. KCN elixir 2 hộp",
      "2) NMN JT Lab",
      "",
      "Cảm ơn em 🥰🥰",
      "10:32",
    ].join("\n");
    const { lines, truncated } = parsePastedList(msg);
    expect(truncated).toBe(false);
    expect(lines).toEqual([
      { text: "Curel sữa rửa mặt 150ml", qty: 2 },
      { text: "Majolica mascara màu 99", qty: 1 },
      { text: "KCN elixir", qty: 2 },
      { text: "NMN JT Lab", qty: 1 },
      { text: "Cảm ơn em", qty: 1 },
    ]);
  });

  it("tách theo dấu chấm phẩy và xuống dòng Windows", () => {
    expect(parsePastedList("Curel x2; Pocky\r\nMatcha").lines.map((l) => l.text)).toEqual(["Curel", "Pocky", "Matcha"]);
  });

  it("bỏ dòng chỉ có ký hiệu / số", () => {
    expect(parsePastedList("---\n***\n123\n...").lines).toEqual([]);
  });

  it("giới hạn số dòng", () => {
    const text = Array.from({ length: MAX_PASTE_LINES + 5 }, (_, i) => `Sản phẩm ${i}`).join("\n");
    const r = parsePastedList(text);
    expect(r.lines).toHaveLength(MAX_PASTE_LINES);
    expect(r.truncated).toBe(true);
  });

  it("cắt lời khách quá dài", () => {
    expect(parsePastedList("a".repeat(800)).lines[0]!.text).toHaveLength(500);
  });

  it("chuỗi rỗng", () => {
    expect(parsePastedList("")).toEqual({ lines: [], truncated: false });
  });
});

describe("pickAutoMatch", () => {
  it("không có gợi ý", () => {
    expect(pickAutoMatch([])).toBeNull();
  });
  it("điểm dưới ngưỡng", () => {
    expect(pickAutoMatch([{ variantId: "a", score: AUTO_MATCH_SCORE - 0.01 }])).toBeNull();
  });
  it("một gợi ý đạt ngưỡng", () => {
    expect(pickAutoMatch([{ variantId: "a", score: 0.9 }, { variantId: "b", score: 0.5 }])).toBe("a");
  });
  it("hai SKU gần bằng điểm thì mơ hồ, không tự chọn", () => {
    expect(pickAutoMatch([{ variantId: "a", score: 0.9 }, { variantId: "b", score: 0.88 }])).toBeNull();
  });
  it("không phụ thuộc thứ tự đầu vào", () => {
    expect(pickAutoMatch([{ variantId: "b", score: 0.6 }, { variantId: "a", score: 1 }])).toBe("a");
  });
});

describe("pasteSummary", () => {
  const t = createTranslator(MESSAGES.vi);
  it("tất cả khớp", () => {
    expect(pasteSummary(t, 3, 3, false)).toBe("Đã tách 3 mục: tất cả đã khớp sản phẩm.");
  });
  it("một phần khớp, bị cắt bớt", () => {
    expect(pasteSummary(t, 5, 2, true)).toBe(`Đã tách 5 mục: 2 tự khớp, 3 cần chọn sản phẩm. Chỉ lấy ${MAX_PASTE_LINES} mục đầu.`);
    expect(pasteSummary(createTranslator(MESSAGES.en), 3, 3, false)).toBe("Split into 3 items: all matched to products.");
  });
});
