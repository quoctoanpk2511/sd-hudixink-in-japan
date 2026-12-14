"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { can, getCurrentUser, PermissionError } from "@/lib/auth";
import { getT } from "@/i18n/server";
import { runAction, type ActionResult } from "@/lib/action-result";
import { UserError } from "@/lib/user-error";
import { validateUpload } from "./import-plan";
import { buildPreview, runImport, type ImportCaps } from "./import-service";
import type { ImportMode, ImportOutcome, ImportPreview } from "./import-types";

const modeSchema = z.enum(["template", "legacy"]);

/** Kiểm tra quyền + đọc file từ FormData. Ném lỗi (runAction chuyển thành ActionResult). */
async function prepare(formData: FormData): Promise<{ buf: ArrayBuffer; mode: ImportMode; caps: ImportCaps }> {
  const [user, t] = await Promise.all([getCurrentUser(), getT()]);
  const caps: ImportCaps = {
    product: can(user, "product.write"),
    order: can(user, "order.create") && can(user, "customer.write"),
    customer: can(user, "customer.write"),
    vendor: can(user, "vendor.write"),
    cost: can(user, "finance.view_cost"),
  };
  const modeParsed = modeSchema.safeParse(formData.get("mode"));
  if (!modeParsed.success) throw new UserError(t("settings.import.modeInvalid"));
  const mode = modeParsed.data;
  if (mode === "legacy" ? !caps.order : !caps.product && !caps.order && !caps.customer && !caps.vendor) {
    throw new PermissionError(mode === "legacy" ? "order.create" : "product.write");
  }

  const file = formData.get("file");
  const check = validateUpload(file instanceof File ? file : null, t);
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
    for (const p of ["/products", "/customers", "/vendors", "/orders"]) revalidatePath(p);
  }
  return result;
}
