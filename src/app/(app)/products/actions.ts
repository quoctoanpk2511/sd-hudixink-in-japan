"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getT } from "@/i18n/server";
import { can } from "@/lib/auth";
import { runAction, zodFail, type ActionResult } from "@/lib/action-result";
import { id as idSchema } from "@/lib/schemas/common";
import { aliasSchema, productSchema, variantSchema } from "@/lib/schemas/product";
import { createClient } from "@/lib/supabase/server";
import { UserError } from "@/lib/user-error";
import { deleteRecordSchema } from "./_lib/delete";
import { formToObject, normalizeAlias } from "./_lib/form-data";
import { guard } from "./_lib/guard";

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** Nhãn lưu trong DB, nhiều nơi so sánh đúng chuỗi này để ẩn: không dịch. */
const DEFAULT_VARIANT_LABEL = "Mặc định";

const optId = idSchema("sản phẩm").optional();

/** Chọn thương hiệu có sẵn hoặc tạo mới theo tên (không phân biệt hoa thường). */
async function resolveBrand(supabase: Supabase, brandId: string | null, brandName: string | null) {
  if (!brandName) return brandId;
  const found = await supabase.from("brands").select("id").ilike("name", brandName.replace(/[\\%_]/g, "\\$&")).limit(1);
  if (found.error) throw found.error;
  if (found.data?.[0]) return found.data[0].id;
  const created = await supabase.from("brands").insert({ name: brandName }).select("id").single();
  if (created.error) throw created.error;
  return created.data.id;
}

/** Tạo hoặc sửa sản phẩm. Có `id` -> sửa. Tạo mới xong chuyển tới trang chi tiết. Quyền: product.write. */
export async function saveProductAction(fd: FormData): Promise<ActionResult<{ id: string }>> {
  const auth = await guard("product.write");
  if (!auth.ok) return auth;
  const raw = formToObject(fd, { arrays: ["shippingRestrictions"], bools: ["isActive"] });
  const idParsed = optId.safeParse(typeof raw.id === "string" && raw.id ? raw.id : undefined);
  if (!idParsed.success) return zodFail(idParsed.error);
  const parsed = productSchema.safeParse(raw);
  if (!parsed.success) return zodFail(parsed.error);
  const p = parsed.data;
  const productId = idParsed.data;
  const t = await getT();

  const res = await runAction(async () => {
    const supabase = await createClient();
    const brandId = await resolveBrand(supabase, p.brandId, p.brandName);
    const row = {
      name_vi: p.nameVi,
      name_origin: p.nameOrigin,
      brand_id: brandId,
      category_id: p.categoryId,
      uom: p.uom,
      markup_pct: p.markupPct,
      shipping_restrictions: p.shippingRestrictions,
      source_url: p.sourceUrl,
      note: p.note,
      is_active: p.isActive,
    };
    if (productId) {
      const { data, error } = await supabase.from("products").update(row).eq("id", productId).select("id");
      if (error) throw error;
      if (!data?.length) throw new UserError(t("masterData.product.error.notFound"));
      return { id: productId };
    }
    // `sku` do DB tự sinh (trigger assign_document_number ghi đè giá trị client).
    const { data, error } = await supabase.from("products").insert({ ...row, sku: "" }).select("id").single();
    if (error) throw error;
    // Mỗi sản phẩm cần ít nhất một biến thể để đưa vào đơn hàng.
    await supabase.from("product_variants").insert({ product_id: data.id, variant_sku: "", label: DEFAULT_VARIANT_LABEL });
    return { id: data.id };
  }, productId ? t("masterData.product.action.saved") : t("masterData.product.action.created"));

  if (res.ok) {
    revalidatePath("/products");
    revalidatePath(`/products/${res.data.id}`);
    if (!productId) redirect(`/products/${res.data.id}`);
  }
  return res;
}

const variantExtra = z.object({ id: idSchema("biến thể").optional() });

/** Tạo hoặc sửa biến thể. Giá vốn tham khảo chỉ được ghi khi có finance.view_cost. Quyền: product.write. */
export async function saveVariantAction(fd: FormData): Promise<ActionResult<{ id: string }>> {
  const auth = await guard("product.write");
  if (!auth.ok) return auth;
  const user = auth.data;
  const raw = formToObject(fd, { bools: ["isActive"] });
  if (raw.id === "") delete raw.id;
  const parsed = variantSchema.safeParse(raw);
  if (!parsed.success) return zodFail(parsed.error);
  const extra = variantExtra.safeParse(raw);
  if (!extra.success) return zodFail(extra.error);
  const v = parsed.data;
  const variantId = extra.data.id;
  const t = await getT();
  const canCost = can(user, "finance.view_cost");

  const res = await runAction(async () => {
    const supabase = await createClient();
    const row = {
      label: v.label,
      jan_code: v.janCode,
      weight_g: v.weightG,
      is_active: v.isActive,
      ...(canCost ? { ref_cost_jpy: v.refCostJpy } : {}),
    };
    if (variantId) {
      const { data, error } = await supabase
        .from("product_variants")
        .update(row)
        .eq("id", variantId)
        .eq("product_id", v.productId)
        .select("id");
      if (error) throw error;
      if (!data?.length) throw new UserError(t("masterData.product.error.variantNotFound"));
      return { id: variantId };
    }
    const { data, error } = await supabase
      .from("product_variants")
      .insert({ ...row, product_id: v.productId, variant_sku: "" })
      .select("id")
      .single();
    if (error) throw error;
    return { id: data.id };
  }, variantId ? t("masterData.product.action.variantSaved") : t("masterData.product.action.variantAdded"));

  if (res.ok) revalidatePath(`/products/${v.productId}`);
  return res;
}

const aliasInput = aliasSchema.extend({ variantId: idSchema("biến thể") });

/** Thêm bí danh (lưu chữ thường) cho một biến thể. Quyền: product.write. */
export async function addAliasAction(fd: FormData): Promise<ActionResult<{ id: string }>> {
  const auth = await guard("product.write");
  if (!auth.ok) return auth;
  const parsed = aliasInput.safeParse(formToObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const t = await getT();
  const alias = normalizeAlias(parsed.data.alias);
  if (!alias) {
    const message = t("masterData.product.error.aliasRequired");
    return { ok: false, error: message, fieldErrors: { alias: message } };
  }

  const res = await runAction(async () => {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("product_aliases")
      .insert({ variant_id: parsed.data.variantId, alias })
      .select("id")
      .single();
    if (error) {
      if (error.code === "23505") throw new UserError(t("masterData.product.error.aliasDuplicate"));
      throw error;
    }
    return { id: data.id };
  }, t("masterData.product.action.aliasAdded"));

  if (res.ok) revalidatePath(`/products/${parsed.data.productId}`);
  return res;
}

const deleteAliasInput = z.object({ aliasId: idSchema("bí danh"), productId: idSchema("sản phẩm") });

/** Xoá bí danh (được phép xoá cứng). Quyền: product.write. */
export async function deleteAliasAction(fd: FormData): Promise<ActionResult> {
  const auth = await guard("product.write");
  if (!auth.ok) return auth;
  const parsed = deleteAliasInput.safeParse(formToObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const t = await getT();
  const res = await runAction(async () => {
    const supabase = await createClient();
    const { error } = await supabase.from("product_aliases").delete().eq("id", parsed.data.aliasId);
    if (error) throw error;
  }, t("masterData.product.action.aliasDeleted"));
  if (res.ok) revalidatePath(`/products/${parsed.data.productId}`);
  return res;
}

/** Xoá hẳn sản phẩm chưa có chứng từ nào dùng (RPC delete_product), xong về danh sách. Quyền: product.delete. */
export async function deleteProductAction(fd: FormData): Promise<ActionResult> {
  const auth = await guard("product.delete");
  if (!auth.ok) return auth;
  const parsed = deleteRecordSchema("sản phẩm").safeParse(formToObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const res = await runAction(async () => {
    const supabase = await createClient();
    const { error } = await supabase.rpc("delete_product", { p_id: parsed.data.id });
    if (error) throw error;
  });
  if (res.ok) {
    revalidatePath("/products");
    redirect("/products");
  }
  return res;
}
