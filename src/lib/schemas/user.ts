import { z } from "zod";
import { checkbox, optionalText, requiredText } from "./common";

export const createUserSchema = z.object({
  email: z.email({ error: "Email không hợp lệ" }),
  password: z.string({ error: "Vui lòng nhập mật khẩu" }).min(8, { error: "Mật khẩu tối thiểu 8 ký tự" }).max(72, { error: "Mật khẩu tối đa 72 ký tự" }),
  fullName: requiredText("họ tên", 200),
  region: z.preprocess((v) => (v === "" ? null : v), z.enum(["JP", "VN"], { error: "Khu vực không hợp lệ" }).nullable()).default(null),
  roleCodes: z.array(z.string().min(1)).min(1, { error: "Chọn ít nhất một vai trò" }),
});
export type CreateUserInput = z.infer<typeof createUserSchema>;

export const updateUserSchema = z.object({
  userId: z.guid({ error: "Thiếu mã người dùng" }),
  fullName: requiredText("họ tên", 200),
  region: z.preprocess((v) => (v === "" ? null : v), z.enum(["JP", "VN"]).nullable()).default(null),
  isActive: checkbox,
  roleCodes: z.array(z.string().min(1)).min(1, { error: "Chọn ít nhất một vai trò" }),
  note: optionalText(),
});

export const resetPasswordSchema = z.object({
  userId: z.guid({ error: "Thiếu mã người dùng" }),
  password: createUserSchema.shape.password,
});
