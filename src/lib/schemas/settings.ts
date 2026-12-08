import { z } from "zod";
import { id, money, optionalId, optionalPercent } from "./common";

export const fxRateSchema = z.object({
  fxRate: z.preprocess(
    (v) => (typeof v === "string" ? Number(v.trim().replace(",", ".")) : v),
    z
      .number({ error: "Tỷ giá không hợp lệ" })
      .positive({ error: "Tỷ giá phải lớn hơn 0" })
      .max(10000, { error: "Tỷ giá quá lớn" })
      .refine((n) => Math.round(n * 10000) / 10000 === n, { error: "Tỷ giá tối đa 4 chữ số thập phân" }),
  ),
});

export const appSettingsSchema = z.object({
  defaultMarkupPct: optionalPercent("% lãi mặc định").refine((v) => v !== null, { error: "Vui lòng nhập % lãi" }),
  priceRoundingVnd: money("Bước làm tròn").refine((n) => n > 0, { error: "Bước làm tròn phải lớn hơn 0" }),
  defaultPackingPerUnitVnd: money("Đóng gói ước tính"),
  defaultDepositPct: optionalPercent("% cọc mặc định"),
  defaultCarrierId: optionalId,
  defaultAllocationMethod: z.enum(["by_weight", "by_qty", "manual"], { error: "Cách phân bổ không hợp lệ" }),
  quoteReminderDays: z.preprocess(
    (v) => (typeof v === "string" ? Number(v) : v),
    z.number({ error: "Số ngày không hợp lệ" }).int().min(1, { error: "Tối thiểu 1 ngày" }).max(60),
  ),
});

export const rolePermissionSchema = z.object({
  roleId: id("vai trò"),
  permissionCode: z.string().min(1),
  granted: z.boolean(),
});

const stripDiacritics = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D");
const clean = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** Tài khoản nhận tiền (VietQR). Để trống cả 3 trường tài khoản = xoá cấu hình (bin/accountNo/accountName = null). */
export const bankSettingsSchema = z
  .object({
    bankBin: z.preprocess(clean, z.string()),
    bankAccountNo: z.preprocess((v) => clean(v).replace(/\s+/g, ""), z.string()),
    bankAccountName: z.preprocess((v) => stripDiacritics(clean(v)).toUpperCase().replace(/\s+/g, " "), z.string()),
    paymentContentPrefix: z.preprocess(
      (v) => (clean(v) === "" ? "HDX" : clean(v).toUpperCase()),
      z.string().regex(/^[A-Z0-9]{1,10}$/, { error: "Tiền tố nội dung gồm 1–10 chữ cái/số, không dấu" }),
    ),
  })
  .superRefine((v, ctx) => {
    if (!(v.bankBin || v.bankAccountNo || v.bankAccountName)) return;
    const bad = (path: string, message: string) => ctx.addIssue({ code: "custom", path: [path], message });
    if (!/^\d{6}$/.test(v.bankBin)) bad("bankBin", "Vui lòng chọn ngân hàng hoặc nhập mã BIN 6 chữ số");
    if (!/^[A-Za-z0-9]{1,19}$/.test(v.bankAccountNo)) bad("bankAccountNo", "Số tài khoản gồm 1–19 chữ/số");
    if (!v.bankAccountName) bad("bankAccountName", "Vui lòng nhập tên chủ tài khoản");
    else if (!/^[A-Z0-9 ]{1,50}$/.test(v.bankAccountName))
      bad("bankAccountName", "Tên chủ tài khoản chỉ gồm chữ IN HOA không dấu, số và khoảng trắng, tối đa 50 ký tự");
  })
  .transform((v) => {
    const set = !!(v.bankBin || v.bankAccountNo || v.bankAccountName);
    return {
      bin: set ? v.bankBin : null,
      accountNo: set ? v.bankAccountNo : null,
      accountName: set ? v.bankAccountName : null,
      prefix: v.paymentContentPrefix,
    };
  });
export type BankSettingsInput = z.infer<typeof bankSettingsSchema>;
