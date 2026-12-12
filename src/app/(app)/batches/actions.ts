"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getT } from "@/i18n/server";
import { requirePermission } from "@/lib/auth";
import { runAction, toActionError, zodFail, type ActionResult } from "@/lib/action-result";
import type { Permission } from "@/lib/permissions";
import { STATUS_PERMISSION } from "@/lib/order-status";
import { UserError } from "@/lib/user-error";
import { setActualCostsSchema, batchIdSchema } from "@/lib/schemas/batch";
import { createClient } from "@/lib/supabase/server";
import { id as idSchema } from "@/lib/schemas/common";
import { NEXT_BATCH_STATUS, validateParcelForBasis, isBatchLocked } from "./_lib/meta";
import {
  batchCostFormSchema,
  batchSettingsSchema,
  bulkStatusSchema,
  createBatchFormSchema,
  itemIdsSchema,
  parcelFormSchema,
} from "./_lib/schemas";

type State = ActionResult<unknown> | null;

function raw(fd: FormData) {
  const o: Record<string, string> = {};
  for (const [k, v] of fd.entries()) if (typeof v === "string") o[k] = v;
  return o;
}

/** Kiểm tra quyền (Server Action tự kiểm tra lại). Trả kết quả lỗi nếu thiếu quyền. */
async function deny(permission: Permission): Promise<ActionResult<never> | null> {
  try {
    await requirePermission(permission);
    return null;
  } catch (e) {
    const digest = (e as { digest?: unknown } | null)?.digest;
    if (typeof digest === "string" && digest.startsWith("NEXT_")) throw e;
    return { ok: false, error: await toActionError(e) };
  }
}

function refresh(batchId?: string) {
  revalidatePath("/batches");
  if (batchId) revalidatePath(`/batches/${batchId}`);
  revalidatePath("/reports");
}

/** Tạo đợt (RPC create_batch) rồi chuyển sang trang chi tiết. Quyền: batch.write. */
export async function createBatchAction(_prev: State, fd: FormData): Promise<State> {
  const denied = await deny("batch.write");
  if (denied) return denied;
  const parsed = createBatchFormSchema.safeParse(raw(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const res = await runAction(async () => {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("create_batch", {
      p_name: parsed.data.name,
      p_carrier_id: parsed.data.carrierId as unknown as string, // RPC nhận NULL; kiểu sinh tự động chưa cho phép
      p_note: parsed.data.note as unknown as string,
      p_transport_mode: parsed.data.transportMode,
      p_courier_name: parsed.data.courierName ?? undefined,
    });
    if (error) throw error;
    return data as string;
  });
  if (!res.ok) return res;
  refresh();
  redirect(`/batches/${res.data}`);
}

/** Sửa thông tin đợt (bảng batches). Quyền: batch.write. Đợt CLOSED bị guard trigger chặn. */
export async function updateBatchAction(_prev: State, fd: FormData): Promise<State> {
  const t = await getT();
  const denied = await deny("batch.write");
  if (denied) return denied;
  const parsed = batchSettingsSchema.safeParse(raw(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const d = parsed.data;
  const handCarry = d.transportMode === "HAND_CARRY";
  const res = await runAction(async () => {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("batches")
      .update({
        name: d.name,
        transport_mode: d.transportMode,
        // Mỗi hình thức chỉ giữ thông tin của mình.
        carrier_id: handCarry ? null : d.carrierId,
        tracking_no: handCarry ? null : d.trackingNo,
        courier_name: handCarry ? d.courierName : null,
        courier_phone: handCarry ? d.courierPhone : null,
        flight_no: handCarry ? d.flightNo : null,
        ship_date: d.shipDate,
        eta: d.eta,
        arrived_date: d.arrivedDate,
        weight_basis: d.weightBasis,
        volumetric_divisor: d.volumetricDivisor,
        rate_per_kg: d.ratePerKg,
        rate_currency: d.rateCurrency,
        min_fee: d.minFee,
        allocation_method: d.allocationMethod,
        shipping_actual_vnd: d.shippingActualVnd,
        note: d.note,
      })
      .eq("id", d.batchId)
      .select("id");
    if (error) throw error;
    if (!data?.length) throw new UserError(t("batches.error.notFoundOrDenied"));
    return undefined;
  }, t("batches.action.saved"));
  if (res.ok) refresh(d.batchId);
  return res;
}

/** COLLECTING -> SHIPPED -> ARRIVED. Quyền: batch.write. */
export async function setBatchStatusAction(_prev: State, fd: FormData): Promise<State> {
  const t = await getT();
  const denied = await deny("batch.write");
  if (denied) return denied;
  const parsed = batchIdSchema.safeParse(raw(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const batchId = parsed.data.batchId;
  const res = await runAction(async () => {
    const supabase = await createClient();
    const { data: cur, error: e1 } = await supabase
      .from("batches")
      .select("status, ship_date, arrived_date")
      .eq("id", batchId)
      .maybeSingle();
    if (e1) throw e1;
    if (!cur) throw new UserError(t("batches.error.notFound"));
    const next = NEXT_BATCH_STATUS[cur.status as keyof typeof NEXT_BATCH_STATUS];
    if (!next) throw new UserError(t("batches.error.noNext"));
    const today = new Date().toISOString().slice(0, 10);
    const patch =
      next.to === "SHIPPED"
        ? { status: next.to, ship_date: cur.ship_date ?? today }
        : { status: next.to, arrived_date: cur.arrived_date ?? today };
    const { data, error } = await supabase.from("batches").update(patch).eq("id", batchId).select("id");
    if (error) throw error;
    if (!data?.length) throw new UserError(t("batches.error.noEditPermission"));
    return undefined;
  }, t("batches.action.statusUpdated"));
  if (res.ok) refresh(batchId);
  return res;
}

/** Thêm dòng PURCHASED chưa có đợt vào đợt (RPC assign_items_to_batch). Quyền: batch.write. */
export async function assignItemsAction(_prev: State, fd: FormData): Promise<State> {
  const t = await getT();
  const denied = await deny("batch.write");
  if (denied) return denied;
  const parsed = itemIdsSchema.safeParse({ batchId: fd.get("batchId"), ids: fd.getAll("ids") });
  if (!parsed.success) return zodFail(parsed.error);
  const { batchId, ids } = parsed.data;
  const res = await runAction(async () => {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("assign_items_to_batch", { p_item_ids: ids, p_batch_id: batchId });
    if (error) throw error;
    return data as number;
  });
  if (!res.ok) return res;
  refresh(batchId);
  return { ok: true, data: res.data, message: t("batches.action.added", { n: res.data }) };
}

/**
 * Thao tác hàng loạt trên dòng của đợt. `intent` = "remove" (gỡ khỏi đợt, batch.write)
 * hoặc PACKED/SHIPPED (status.jp) / ARRIVED_VN/DELIVERED (status.vn) qua set_order_items_status.
 */
export async function bulkItemsAction(_prev: State, fd: FormData): Promise<State> {
  const t = await getT();
  const parsed = itemIdsSchema.safeParse({ batchId: fd.get("batchId"), ids: fd.getAll("ids") });
  if (!parsed.success) return zodFail(parsed.error);
  const { batchId, ids } = parsed.data;
  const intent = String(fd.get("intent") ?? "");

  let status: string | null = null;
  if (intent === "remove") {
    const denied = await deny("batch.write");
    if (denied) return denied;
  } else {
    const st = bulkStatusSchema.safeParse({ status: intent });
    if (!st.success) return zodFail(st.error);
    status = st.data.status;
    const need = STATUS_PERMISSION[status as keyof typeof STATUS_PERMISSION];
    if (!need) return { ok: false, error: t("batches.error.badStatus") };
    const denied = await deny(need);
    if (denied) return denied;
  }

  const res = await runAction(async () => {
    const supabase = await createClient();
    // Chỉ thao tác trên dòng thuộc đúng đợt này.
    const { data: own, error: e0 } = await supabase
      .from("order_items")
      .select("id")
      .eq("batch_id", batchId)
      .in("id", ids);
    if (e0) throw e0;
    if ((own?.length ?? 0) !== new Set(ids).size) throw new UserError(t("batches.error.notInBatch"));
    if (status === null) {
      const { data, error } = await supabase.rpc("assign_items_to_batch", { p_item_ids: ids, p_batch_id: null as unknown as string });
      if (error) throw error;
      return { count: data as number, removed: true };
    }
    const { data, error } = await supabase.rpc("set_order_items_status", { p_item_ids: ids, p_status: status });
    if (error) throw error;
    return { count: data as number, removed: false };
  });
  if (!res.ok) return res;
  refresh(batchId);
  return {
    ok: true,
    data: res.data,
    message: res.data.removed
      ? t("batches.action.removed", { n: res.data.count })
      : t("batches.action.itemsStatus", { n: res.data.count }),
  };
}

/** Thêm / sửa thùng. Quyền: batch.write. Thùng cần kích thước khi cách tính cân là volumetric/max. */
export async function saveParcelAction(_prev: State, fd: FormData): Promise<State> {
  const t = await getT();
  const denied = await deny("batch.write");
  if (denied) return denied;
  const parsed = parcelFormSchema.safeParse(raw(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const d = parsed.data;
  const res = await runAction(async () => {
    const supabase = await createClient();
    const { data: b, error: e1 } = await supabase
      .from("batches")
      .select("weight_basis, status")
      .eq("id", d.batchId)
      .maybeSingle();
    if (e1) throw e1;
    if (!b) throw new UserError(t("batches.error.notFound"));
    if (isBatchLocked(b.status)) throw new UserError(t("batches.error.locked"));
    const dimError = validateParcelForBasis(
      { weightKg: d.weightKg, lengthCm: d.lengthCm, widthCm: d.widthCm, heightCm: d.heightCm },
      b.weight_basis,
    );
    if (dimError) throw new UserError(t(dimError));
    const row = { weight_kg: d.weightKg, length_cm: d.lengthCm, width_cm: d.widthCm, height_cm: d.heightCm };
    if (d.parcelId) {
      const { data, error } = await supabase
        .from("batch_parcels")
        .update(row)
        .eq("id", d.parcelId)
        .eq("batch_id", d.batchId)
        .select("id");
      if (error) throw error;
      if (!data?.length) throw new UserError(t("batches.error.parcelNotFound"));
    } else {
      const { error } = await supabase.from("batch_parcels").insert({ batch_id: d.batchId, ...row });
      if (error) throw error;
    }
    return undefined;
  }, t("batches.action.parcelSaved"));
  if (res.ok) refresh(d.batchId);
  return res;
}

export async function deleteParcelAction(_prev: State, fd: FormData): Promise<State> {
  const t = await getT();
  const denied = await deny("batch.write");
  if (denied) return denied;
  const batchId = idSchema("đợt").safeParse(fd.get("batchId"));
  const parcelId = idSchema("thùng").safeParse(fd.get("parcelId"));
  if (!batchId.success) return zodFail(batchId.error);
  if (!parcelId.success) return zodFail(parcelId.error);
  const res = await runAction(async () => {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("batch_parcels")
      .delete()
      .eq("id", parcelId.data)
      .eq("batch_id", batchId.data)
      .select("id");
    if (error) throw error;
    if (!data?.length) throw new UserError(t("batches.error.parcelDeleteFailed"));
    return undefined;
  }, t("batches.action.parcelDeleted"));
  if (res.ok) refresh(batchId.data);
  return res;
}

/** Thêm chi phí đợt (đóng gói / hải quan / khác). Quyền: batch.write. */
export async function saveBatchCostAction(_prev: State, fd: FormData): Promise<State> {
  const t = await getT();
  const denied = await deny("batch.write");
  if (denied) return denied;
  const parsed = batchCostFormSchema.safeParse(raw(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const d = parsed.data;
  const res = await runAction(async () => {
    const supabase = await createClient();
    const { error } = await supabase
      .from("batch_costs")
      .insert({ batch_id: d.batchId, type: d.kind, amount_vnd: d.amountVnd, note: d.note });
    if (error) throw error;
    return undefined;
  }, t("batches.action.costAdded"));
  if (res.ok) refresh(d.batchId);
  return res;
}

export async function deleteBatchCostAction(_prev: State, fd: FormData): Promise<State> {
  const t = await getT();
  const denied = await deny("batch.write");
  if (denied) return denied;
  const batchId = idSchema("đợt").safeParse(fd.get("batchId"));
  const costId = idSchema("chi phí").safeParse(fd.get("costId"));
  if (!batchId.success) return zodFail(batchId.error);
  if (!costId.success) return zodFail(costId.error);
  const res = await runAction(async () => {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("batch_costs")
      .delete()
      .eq("id", costId.data)
      .eq("batch_id", batchId.data)
      .select("id");
    if (error) throw error;
    if (!data?.length) throw new UserError(t("batches.error.costDeleteFailed"));
    return undefined;
  }, t("batches.action.costDeleted"));
  if (res.ok) refresh(batchId.data);
  return res;
}

/** Tính cân tính cước, cước tính ra và phân bổ chi phí xuống dòng (RPC recalculate_batch). Quyền: batch.write. */
export async function recalculateBatchAction(_prev: State, fd: FormData): Promise<State> {
  const t = await getT();
  const denied = await deny("batch.write");
  if (denied) return denied;
  const parsed = batchIdSchema.safeParse(raw(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const res = await runAction(async () => {
    const supabase = await createClient();
    const { error } = await supabase.rpc("recalculate_batch", { p_batch_id: parsed.data.batchId });
    if (error) throw error;
    return undefined;
  }, t("batches.action.recalculated"));
  if (res.ok) refresh(parsed.data.batchId);
  return res;
}

/** Chế độ manual: nhập cước / đóng gói mỗi đv cho một dòng (RPC set_item_actual_costs). Quyền: batch.write. */
export async function setItemActualCostsAction(_prev: State, fd: FormData): Promise<State> {
  const t = await getT();
  const denied = await deny("batch.write");
  if (denied) return denied;
  const data = raw(fd);
  const parsed = setActualCostsSchema.safeParse(data);
  const batch = idSchema("đợt").safeParse(data.batchId);
  if (!parsed.success) return zodFail(parsed.error);
  if (!batch.success) return zodFail(batch.error);
  const res = await runAction(async () => {
    const supabase = await createClient();
    const { error } = await supabase.rpc("set_item_actual_costs", {
      p_order_item_id: parsed.data.orderItemId,
      p_unit_shipping_vnd: parsed.data.unitShippingVnd,
      p_unit_packing_vnd: parsed.data.unitPackingVnd,
    });
    if (error) throw error;
    return undefined;
  }, t("batches.action.itemCostSaved"));
  if (res.ok) refresh(batch.data);
  return res;
}

/** Đóng sổ đợt (RPC close_batch). Quyền: batch.close. */
export async function closeBatchAction(_prev: State, fd: FormData): Promise<State> {
  const t = await getT();
  const denied = await deny("batch.close");
  if (denied) return denied;
  const parsed = batchIdSchema.safeParse(raw(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const res = await runAction(async () => {
    const supabase = await createClient();
    const { error } = await supabase.rpc("close_batch", { p_batch_id: parsed.data.batchId });
    if (error) throw error;
    return undefined;
  }, t("batches.action.closed"));
  if (res.ok) refresh(parsed.data.batchId);
  return res;
}
