import { z } from "zod";

/** Chuỗi: trim; rỗng/undefined -> null. */
export const optionalText = (max = 2000) =>
  z.preprocess(
    (v) => {
      if (v == null) return null;
      if (typeof v !== "string") return v;
      const t = v.trim();
      return t === "" ? null : t;
    },
    z.string({ error: "Giá trị không hợp lệ" }).max(max, { error: `Tối đa ${max} ký tự` }).nullable(),
  );

/** Chuỗi bắt buộc, đã trim. */
export const requiredText = (label: string, max = 500) =>
  z
    .string({ error: `Vui lòng nhập ${label}` })
    .trim()
    .min(1, { error: `Vui lòng nhập ${label}` })
    .max(max, { error: `${label} tối đa ${max} ký tự` });

const toNumber = (v: unknown) => {
  if (typeof v === "string") {
    const t = v.trim().replace(/\s/g, "");
    return t === "" ? undefined : Number(t);
  }
  return v;
};

/** Số nguyên không âm (VND / JPY). Nhận chuỗi số từ FormData. */
export const money = (label = "Số tiền") =>
  z.preprocess(
    toNumber,
    z
      .number({ error: `${label} không hợp lệ` })
      .int({ error: `${label} phải là số nguyên` })
      .min(0, { error: `${label} không được âm` }),
  );

/** Như money nhưng rỗng -> null. */
export const optionalMoney = (label = "Số tiền") =>
  z.preprocess(
    (v) => (toNumber(v) === undefined ? null : toNumber(v)),
    money(label).nullable(),
  );

/** Số lượng nguyên dương. */
export const quantity = z.preprocess(
  toNumber,
  z
    .number({ error: "Số lượng không hợp lệ" })
    .int({ error: "Số lượng phải là số nguyên" })
    .min(1, { error: "Số lượng tối thiểu là 1" }),
);

/** Phần trăm 0..1000, rỗng -> null. */
export const optionalPercent = (label = "Phần trăm") =>
  z.preprocess(
    (v) => (toNumber(v) === undefined ? null : toNumber(v)),
    z
      .number({ error: `${label} không hợp lệ` })
      .min(0, { error: `${label} không được âm` })
      .max(1000, { error: `${label} quá lớn` })
      .nullable(),
  );

/** Số dương tuỳ chọn (cân nặng, đơn giá cước...). */
export const optionalPositive = (label: string) =>
  z.preprocess(
    (v) => (toNumber(v) === undefined ? null : toNumber(v)),
    z.number({ error: `${label} không hợp lệ` }).positive({ error: `${label} phải lớn hơn 0` }).nullable(),
  );

/** UUID (dạng lỏng, chấp nhận mọi version). */
export const id = (label = "mã") => z.guid({ error: `Thiếu hoặc sai ${label}` });
export const optionalId = z.preprocess(
  (v) => (v == null || (typeof v === "string" && v.trim() === "") ? null : v),
  z.guid({ error: "Mã không hợp lệ" }).nullable(),
);

/** yyyy-MM-dd */
export const dateStr = (label = "Ngày") =>
  z
    .string({ error: `${label} không hợp lệ` })
    .regex(/^\d{4}-\d{2}-\d{2}$/, { error: `${label} không hợp lệ` });

export const isoDateTime = (label = "Thời điểm") =>
  z.string({ error: `${label} không hợp lệ` }).refine((s) => !Number.isNaN(Date.parse(s)), {
    error: `${label} không hợp lệ`,
  });

/** Checkbox FormData: "on"/"true"/true -> true. */
export const checkbox = z.preprocess(
  (v) => v === true || v === "on" || v === "true" || v === "1",
  z.boolean(),
);
