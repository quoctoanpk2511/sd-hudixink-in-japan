import { z } from "zod";
import { updateUserSchema } from "@/lib/schemas";

/** FormData -> object; trường nhiều giá trị (roleCodes) thành mảng. */
export function userFormToObject(fd: FormData): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of new Set(fd.keys())) {
    const all = fd.getAll(key).filter((v): v is string => typeof v === "string");
    out[key] = key === "roleCodes" ? all : all[all.length - 1];
  }
  if (!("roleCodes" in out)) out.roleCodes = [];
  return out;
}

export const setActiveSchema = z.object({
  userId: z.guid({ error: "Thiếu mã người dùng" }),
  isActive: z.preprocess((v) => v === true || v === "true" || v === "1", z.boolean()),
});

/** updateUserSchema dùng cho form sửa: isActive không có trong form nên mặc định giữ nguyên ở action. */
export const editUserSchema = updateUserSchema.omit({ isActive: true, note: true });
