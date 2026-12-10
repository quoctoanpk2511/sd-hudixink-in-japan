import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { hasErrorTranslation, knownFieldTerm, translateError } from "./error-catalog";

const root = process.cwd();
function files(dir: string, test: (f: string) => boolean): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? files(p, test) : test(p) ? [p] : [];
  });
}

/** Mọi câu trong `raise exception` (kể cả dạng using message = …). */
function dbMessages(): string[] {
  const out = new Set<string>();
  for (const f of files(path.join(root, "supabase/migrations"), (p) => p.endsWith(".sql"))) {
    const sql = fs.readFileSync(f, "utf8").replace(/--[^\n]*/g, "");
    for (const m of sql.matchAll(/raise\s+exception\s+(?:using\s+[^;]*?message\s*=\s*)?'((?:[^']|'')*)'/gi)) {
      out.add(m[1].replace(/''/g, "'"));
    }
  }
  return [...out];
}

describe("error-catalog phủ đủ", () => {
  it("mọi raise exception trong migration đều có bản dịch", () => {
    const msgs = dbMessages();
    expect(msgs.length).toBeGreaterThan(140);
    // Thay % bằng giá trị mẫu như lúc chạy thật; %% là dấu phần trăm.
    const sample = (m: string) => m.replace(/%%/g, "@@").replace(/%/g, "X1").replace(/@@/g, "%");
    expect(msgs.filter((m) => !hasErrorTranslation(sample(m)))).toEqual([]);
  });

  it("mọi thông báo zod tiếng Việt đều có bản dịch, mọi nhãn trường đều có thuật ngữ", () => {
    const inScope = /[\\/]schemas[\\/].*\.ts$|_lib[\\/]schemas\.ts$|-input\.ts$|transfer\.ts$|[\\/]actions\.ts$/;
    const missing: string[] = [];
    for (const f of files(path.join(root, "src"), (p) => inScope.test(p) && !p.includes("(auth)") && !p.endsWith(".test.ts"))) {
      const code = fs.readFileSync(f, "utf8");
      for (const m of code.matchAll(/z\S*\(\{ error: (["`])(.+?)\1|(?:error|message): (["`])(?=[^"`]*[À-ỹ])(.+?)\3|bad\("\w+", "(.+?)"\)/g)) {
        const msg = (m[2] ?? m[4] ?? m[5]).replace(/\$\{[^}]+\}/g, "X1");
        if (!hasErrorTranslation(msg)) missing.push(msg);
      }
      for (const m of code.matchAll(
        /\b(?:requiredText|money|optionalMoney|optionalPercent|optionalPositive|id|idSchema|dateStr|isoDateTime|optionalDate)\("([^"]+)"/g,
      )) {
        if (!knownFieldTerm(m[1])) missing.push(`nhãn: ${m[1]}`);
      }
    }
    expect(missing).toEqual([]);
  });
});

describe("translateError", () => {
  it("DB: chèn biến, dịch mã trạng thái", () => {
    const raw = "Không chuyển được trạng thái dòng 3 từ WISHLIST sang PACKED";
    expect(translateError(raw, "en")).toBe("Item 3 cannot be changed from “Inquiry” to “Packed”.");
    expect(translateError(raw, "vi")).toBe("Mục 3 không thể chuyển từ “Yêu cầu (chưa chốt)” sang “Đã đóng gói”.");
  });
  it("dấu phần trăm thật", () => {
    expect(translateError("% cọc phải trong khoảng 0–100", "en")).toBe("The down payment must be between 0 and 100%.");
  });
  it("mẫu cụ thể được ưu tiên hơn mẫu chung", () => {
    expect(translateError("Đợt BT-1 đã huỷ, không đóng sổ được", "en")).toBe("Shipment BT-1 is cancelled and cannot be closed.");
    expect(translateError("Dòng 2: dữ liệu không hợp lệ", "en")).toBe("Item 2: invalid data.");
  });
  it("form: dịch tên trường, thuật ngữ mới ở cả hai ngôn ngữ", () => {
    expect(translateError("Vui lòng nhập tên đợt", "en")).toBe("Enter shipment name.");
    expect(translateError("Vui lòng nhập tên đợt", "vi")).toBe("Vui lòng nhập tên chuyến hàng");
    expect(translateError("Số tiền phải lớn hơn 0", "en")).toBe("Amount must be greater than 0.");
    expect(translateError("% lãi không được âm", "en")).toBe("Markup % cannot be negative.");
    expect(translateError("Thiếu hoặc sai dòng hàng", "vi")).toBe("Chưa chọn mục hoặc mục không hợp lệ");
  });
  it("không có trong danh mục thì giữ nguyên", () => {
    expect(translateError("Câu đã dịch sẵn", "en")).toBe("Câu đã dịch sẵn");
  });
});
