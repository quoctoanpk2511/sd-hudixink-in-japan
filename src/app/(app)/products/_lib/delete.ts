import { z } from "zod";
import { id as idSchema } from "@/lib/schemas/common";

/** Đầu vào của các Server Action xoá hẳn dữ liệu gốc: chỉ một mã (GUID). */
export const deleteRecordSchema = (label: string) => z.object({ id: idSchema(label) });
