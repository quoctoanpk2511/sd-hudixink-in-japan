import { describe, expect, it } from "vitest";
import { buildVietQrPayload, crc16ccitt, normalizeTransferContent, VietQrError, vietQrSvg } from "./vietqr";

describe("crc16ccitt", () => {
  it('"123456789" -> 29B1', () => expect(crc16ccitt("123456789")).toBe("29B1"));
});

describe("normalizeTransferContent", () => {
  it("bỏ dấu, đ->d, in hoa, chỉ giữ A-Z0-9 và khoảng trắng", () => {
    expect(normalizeTransferContent("  Thanh toán đơn  hàng-SO-0012 ")).toBe("THANH TOAN DON HANGSO0012".slice(0, 25).trim());
    expect(normalizeTransferContent("HDX SO-0012")).toBe("HDX SO0012");
  });
  it("cắt theo max", () => expect(normalizeTransferContent("abcdefghij", 4)).toBe("ABCD"));
});

describe("buildVietQrPayload", () => {
  const base = { bin: "970436", accountNo: "0011001234567", amountVnd: 950000, content: "HDX SO-0012" };
  it("payload đầy đủ khớp bản dựng tay", () => {
    const body =
      "000201" +
      "010212" +
      "3857" + "0010A000000727" + "0127" + "0006970436" + "01130011001234567" + "0208QRIBFTTA" +
      "5303704" +
      "5406950000" +
      "5802VN" +
      "6214" + "0810HDX SO0012" +
      "6304";
    expect(buildVietQrPayload(base)).toBe(body + crc16ccitt(body));
    expect(buildVietQrPayload(base)).toMatch(/6304[0-9A-F]{4}$/);
  });
  it("tổng độ dài TLV khớp", () => {
    const p = buildVietQrPayload(base);
    let i = 0;
    const ids: string[] = [];
    while (i < p.length) {
      ids.push(p.slice(i, i + 2));
      i += 4 + Number(p.slice(i + 2, i + 4));
    }
    expect(i).toBe(p.length);
    expect(ids).toEqual(["00", "01", "38", "53", "54", "58", "62", "63"]);
  });
  it("không số tiền -> 11, không có tag 54", () => {
    const p = buildVietQrPayload({ bin: "970436", accountNo: "123" });
    expect(p).toContain("010211");
    expect(p).not.toContain("5406");
  });
  it("đầu vào sai ném VietQrError", () => {
    expect(() => buildVietQrPayload({ ...base, bin: "97043" })).toThrow(VietQrError);
    expect(() => buildVietQrPayload({ ...base, accountNo: "" })).toThrow(VietQrError);
    expect(() => buildVietQrPayload({ ...base, accountNo: "1".repeat(20) })).toThrow(VietQrError);
    expect(() => buildVietQrPayload({ ...base, amountVnd: 0 })).toThrow(VietQrError);
    expect(() => buildVietQrPayload({ ...base, amountVnd: 1.5 })).toThrow(VietQrError);
    expect(() => buildVietQrPayload({ ...base, amountVnd: 10 ** 13 })).toThrow(VietQrError);
  });
  it("vietQrSvg trả SVG", async () => {
    expect(await vietQrSvg(buildVietQrPayload(base))).toContain("<svg");
  });
});
