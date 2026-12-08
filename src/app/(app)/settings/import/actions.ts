"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { can, getCurrentUser, PermissionError } from "@/lib/auth";
import { runAction, type ActionResult } from "@/lib/action-result";
import { UserError } from "../user-error";
import { validateUpload } from "./import-plan";
import { buildPreview, runImport, type ImportCaps } from "./import-service";
import type { ImportMode, ImportOutcome, ImportPreview } from "./import-types";

const modeSchema = z.enum(["template", "legacy"], { error: "Chế độ nhập không hợp lệ" });

/** Kiểm tra quyền + đọc file từ FormData. Ném lỗi (runAction chuyển thành ActionResult). */
async function prepare(formData: FormData): Promise<{ buf: ArrayBuffer; mode: ImportMode; caps: ImportCaps }> {
  const user = await getCurrentUser();
  const caps: ImportCaps = {
    product: can(user, "product.write"),
    order: can(user, "order.create") && can(user, "customer.write"),
  };
  const modeParsed = modeSchema.safeParse(formData.get("mode"));
  if (!modeParsed.success) throw new UserError(modeParsed.error.issues[0]?.message ?? "Chế độ nhập không hợp lệ");
  const mode = modeParsed.data;
  if (mode === "legacy" ? !caps.order : !caps.product && !caps.order) {
    throw new PermissionError(mode === "legacy" ? "order.create" : "product.write");
  }

  const file = formData.get("file");
  const check = validateUpload(file instanceof File ? file : null);
  if (!check.ok) throw new UserError(check.error);
  return { buf: await (file as File).arrayBuffer(), mode, caps };
}

/** Bước 1: đọc file, trả bản xem trước (chưa ghi DB). */
export async function previewImportAction(formData: FormData): Promise<ActionResult<ImportPreview>> {
  return runAction(async () => {
    const { buf, mode, caps } = await prepare(formData);
    return buildPreview(buf, mode, caps);
  });
}

/** Bước 2: đọc lại file (không tin dữ liệu xem trước từ client) và nhập. */
export async function commitImportAction(formData: FormData): Promise<ActionResult<ImportOutcome>> {
  const result = await runAction(async () => {
    const { buf, mode, caps } = await prepare(formData);
    return runImport(buf, mode, caps);
  });
  if (result.ok) {
    for (const p of ["/products", "/customers", "/orders"]) revalidatePath(p);
  }
  return result;
}
