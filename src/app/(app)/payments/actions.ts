"use server";

import { revalidatePath } from "next/cache";
import { getT } from "@/i18n/server";
import { requirePermission } from "@/lib/auth";
import { runAction, toActionError, zodFail, type ActionResult } from "@/lib/action-result";
import { cancelPaymentSchema, recordPaymentSchema } from "@/lib/schemas/payment";
import { createClient } from "@/lib/supabase/server";
import { compactAllocations, recordPaymentFormToInput, validateAllocations } from "./payment-logic";

function revalidateAll() {
  revalidatePath("/payments");
  revalidatePath("/orders");
  revalidatePath("/");
}

/** Ghi nhận thanh toán (payment.write). Trả id khoản thanh toán. */
export async function recordPaymentAction(
  _prev: ActionResult<{ id: string }> | null,
  formData: FormData,
): Promise<ActionResult<{ id: string }>> {
  try {
    await requirePermission("payment.write");
  } catch (e) {
    return { ok: false, error: await toActionError(e) };
  }

  const parsed = recordPaymentSchema.safeParse(recordPaymentFormToInput(formData));
  if (!parsed.success) return zodFail(parsed.error);
  const v = parsed.data;
  const allocations = compactAllocations(v.allocations);
  const t = await getT();
  const allocErrorKey = validateAllocations(v.amountVnd, allocations);
  if (allocErrorKey) {
    const allocError = t(allocErrorKey);
    return { ok: false, error: allocError, fieldErrors: { allocations: allocError } };
  }

  return runAction(async () => {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("record_payment", {
      p_customer_id: v.customerId,
      p_amount_vnd: v.amountVnd,
      p_kind: v.kind,
      p_method: v.method,
      p_paid_at: v.paidAt,
      // RPC nhận NULL; kiểu sinh tự động chỉ khai báo string.
      p_reference: v.reference as string,
      p_note: v.note as string,
      p_allocations: allocations.map((a) => ({ sales_order_id: a.salesOrderId, amount_vnd: a.amountVnd })),
    });
    if (error) throw error;
    revalidateAll();
    return { id: String(data) };
  }, t("payments.action.recorded"));
}

/** Huỷ thanh toán có lý do (payment.write). */
export async function cancelPaymentAction(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  try {
    await requirePermission("payment.write");
  } catch (e) {
    return { ok: false, error: await toActionError(e) };
  }

  const parsed = cancelPaymentSchema.safeParse({
    paymentId: formData.get("paymentId"),
    reason: formData.get("reason"),
  });
  if (!parsed.success) return zodFail(parsed.error);
  const t = await getT();

  return runAction(async () => {
    const supabase = await createClient();
    const { error } = await supabase.rpc("cancel_payment", {
      p_payment_id: parsed.data.paymentId,
      p_reason: parsed.data.reason,
    });
    if (error) throw error;
    revalidateAll();
  }, t("payments.action.cancelled"));
}
