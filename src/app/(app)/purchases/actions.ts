"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getT } from "@/i18n/server";
import { requirePermission } from "@/lib/auth";
import { runAction, zodFail, type ActionResult } from "@/lib/action-result";
import { formCostCurrency } from "@/lib/cost-currency";
import type { Permission } from "@/lib/permissions";
import { cancelPurchaseSchema, createPurchaseSchema } from "@/lib/schemas/purchase";
import { createClient } from "@/lib/supabase/server";
import { parseOutOfStockIntent, parsePurchaseForm } from "./_lib/purchase-logic";

type Failure = Extract<ActionResult, { ok: false }>;

async function guard(permission: Permission): Promise<Failure | null> {
  const r = await runAction(() => requirePermission(permission));
  return r.ok ? null : r;
}

function refresh() {
  revalidatePath("/purchases");
  revalidatePath("/quotes");
  revalidatePath("/orders");
}

/**
 * Form "Đi mua": tạo phiếu mua (RPC create_purchase, quyền purchase.write)
 * hoặc đánh dấu một dòng Hết hàng (intent "oos:<id>", RPC set_order_items_status, quyền status.jp).
 * Tỷ giá không nhận từ client: DB tự chốt tỷ giá hiện hành.
 */
export async function purchaseFormAction(
  _prev: ActionResult<{ id?: string }> | null,
  formData: FormData,
): Promise<ActionResult<{ id?: string }>> {
  const t = await getT();
  const oosId = parseOutOfStockIntent(formData);
  if (oosId) {
    const denied = await guard("status.jp");
    if (denied) return denied;
    const idCheck = z.guid().safeParse(oosId);
    if (!idCheck.success) return { ok: false, error: t("purchases.action.badItemId") };
    return runAction(async () => {
      const supabase = await createClient();
      const { error } = await supabase.rpc("set_order_items_status", {
        p_item_ids: [idCheck.data],
        p_status: "OUT_OF_STOCK",
      });
      if (error) throw error;
      refresh();
      return {};
    }, t("purchases.action.oosDone"));
  }

  const denied = await guard("purchase.write");
  if (denied) return denied;
  const parsed = createPurchaseSchema.safeParse(parsePurchaseForm(formData));
  if (!parsed.success) return zodFail(parsed.error);
  const input = parsed.data;

  const result = await runAction(async () => {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("create_purchase", {
      p_vendor_id: input.vendorId,
      p_purchase_date: input.purchaseDate,
      p_note: input.note as string,
      p_items: input.items.map((i) => ({
        order_item_id: i.orderItemId,
        qty: i.qty,
        unit_cost_jpy: i.unitCostJpy,
      })),
      p_currency: formCostCurrency(formData),
    });
    if (error) throw error;
    refresh();
    return { id: data as string };
  }, t("purchases.action.created"));
  if (result.ok && result.data.id) redirect(`/purchases/${result.data.id}`);
  return result;
}

/** Huỷ phiếu mua có lý do (RPC cancel_purchase, quyền purchase.write). */
export async function cancelPurchaseAction(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const t = await getT();
  const denied = await guard("purchase.write");
  if (denied) return denied;
  const parsed = cancelPurchaseSchema.safeParse({
    purchaseId: formData.get("purchaseId"),
    reason: formData.get("reason"),
  });
  if (!parsed.success) return zodFail(parsed.error);
  const { purchaseId, reason } = parsed.data;

  return runAction(async () => {
    const supabase = await createClient();
    const { error } = await supabase.rpc("cancel_purchase", { p_purchase_id: purchaseId, p_reason: reason });
    if (error) throw error;
    refresh();
    revalidatePath(`/purchases/${purchaseId}`);
  }, t("purchases.action.cancelled"));
}
