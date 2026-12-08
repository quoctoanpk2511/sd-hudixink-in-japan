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
