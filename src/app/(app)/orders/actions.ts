"use server";

import { revalidatePath } from "next/cache";
import { getT } from "@/i18n/server";
import { requirePermission } from "@/lib/auth";
import { formCostCurrency, recordCurrency } from "@/lib/cost-currency";
import { UserError } from "@/lib/user-error";
import { runAction, zodFail, type ActionResult } from "@/lib/action-result";
import { STATUS_PERMISSION, type ItemStatusCode } from "@/lib/order-status";
import {
  addOrderItemsSchema,
  assignBatchSchema,
  createOrderSchema,
  id as idSchema,
  recordItemCostSchema,
  setItemsStatusSchema,
} from "@/lib/schemas";
import type { TablesUpdate } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";
import { requireAnyPermission } from "./_lib/guard";
import { isItemEditable, parseItemRows, planCancelOrder, sanitizeSearch, toRpcItems } from "./_lib/order-logic";
import { parsePastedList, pickAutoMatch } from "./_lib/paste-list";
import { EXPIRY_PERMISSIONS } from "./_lib/expiry";
import { cancelOrderSchema, deleteOrderSchema, itemExpirySchema, pasteInputSchema, reopenPriceSchema, searchTextSchema, updateItemSchema, updateOrderHeaderSchema } from "./_lib/schemas";
import type { AddressOption, CustomerHit, PasteResult, PastedMatch, VariantHit } from "./_lib/types";

function str(fd: FormData, key: string): string {
  const v = fd.get(key);
  return typeof v === "string" ? v : "";
}

function refresh(orderId?: string) {
  revalidatePath("/orders");
  revalidatePath("/deliveries");
  if (orderId) revalidatePath(`/orders/${orderId}`);
}

// ---------------------------------------------------------------------------
// Tìm kiếm (gọi từ component client, có debounce)
// ---------------------------------------------------------------------------

type VariantRow = {
  variant_id: string;
  product_id: string;
  sku: string;
  variant_sku: string | null;
  product_name: string;
  variant_label: string | null;
  brand_name: string | null;
  weight_g: number | null;
  ref_cost_jpy: number | null;
  ref_cost_currency: string | null;
};

function toVariantHit(r: VariantRow): VariantHit {
  return {
    variantId: r.variant_id,
    productId: r.product_id,
    sku: r.sku,
    variantSku: r.variant_sku ?? null,
    productName: r.product_name,
    variantLabel: r.variant_label ?? null,
    brandName: r.brand_name ?? null,
    weightG: r.weight_g ?? null,
    refCostJpy: r.ref_cost_jpy ?? null,
    // Giá vốn tham khảo cũ chưa có tiền tệ riêng được hiểu là JPY (như DB).
    refCostCurrency: recordCurrency(r.ref_cost_currency, "JPY"),
  };
}

/** Gợi ý SKU theo lời khách (RPC search_variants). Quyền: order.create, order.update hoặc quote.write. */
export async function searchVariantsAction(query: string): Promise<ActionResult<VariantHit[]>> {
  return runAction(async () => {
    await requireAnyPermission(["order.create", "order.update", "quote.write"]);
    const parsed = searchTextSchema.safeParse(query);
    if (!parsed.success) return [];
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("search_variants", { p_query: parsed.data, p_limit: 8 });
    if (error) throw error;
    return (data ?? []).map(toVariantHit);
  });
}

/**
 * Tách danh sách dán từ tin nhắn thành dòng hàng và gợi ý SKU cho từng dòng.
 * Tách lại ở server (không tin dữ liệu đã tách ở client). Lỗi khớp không làm hỏng cả lượt:
 * dòng đó không có gợi ý và `matchFailed` = true.
 * Quyền: order.create hoặc order.update (RPC còn đòi product.read).
 */
export async function parsePastedItemsAction(input: string): Promise<ActionResult<PasteResult>> {
  const parsed = pasteInputSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  return runAction(async () => {
    await requireAnyPermission(["order.create", "order.update"]);
    const { lines, truncated } = parsePastedList(parsed.data);
    const supabase = await createClient();
    let matchFailed = false;
    const out: PastedMatch[] = lines.map((l) => ({ ...l, hits: [], autoVariantId: null }));
    for (let i = 0; i < out.length; i += 6) {
      await Promise.all(
        out.slice(i, i + 6).map(async (line) => {
          const query = line.text.slice(0, 100);
          if (query.length < 2) return;
          const { data, error } = await supabase.rpc("search_variants", { p_query: query, p_limit: 4 });
          if (error) {
            matchFailed = true;
            return;
          }
          const rows = data ?? [];
          line.hits = rows.slice(0, 3).map(toVariantHit);
          line.autoVariantId = pickAutoMatch(rows.map((r) => ({ variantId: r.variant_id, score: r.score })));
        }),
      );
    }
    return { lines: out, truncated, matchFailed };
  });
}

/** Tìm khách theo tên / mã. Quyền: order.create hoặc quote.write (RLS còn đòi customer.read). */
export async function searchCustomersAction(query: string): Promise<ActionResult<CustomerHit[]>> {
  return runAction(async () => {
    await requireAnyPermission(["order.create", "quote.write"]);
    const q = sanitizeSearch(query);
    if (q.length < 1) return [];
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("customers")
      .select("id, code, name, phone")
      .eq("is_active", true)
      .or(`name.ilike.%${q}%,code.ilike.%${q}%`)
      .order("name")
      .limit(8);
    if (error) throw error;
    return (data ?? []).map((c) => ({ id: c.id, code: c.code, name: c.name, phone: c.phone }));
  });
}

/** Địa chỉ của một khách. Quyền: order.create. */
export async function loadAddressesAction(customerId: string): Promise<ActionResult<AddressOption[]>> {
  return runAction(async () => {
    await requirePermission("order.create");
    const parsed = idSchema("khách hàng").safeParse(customerId);
    if (!parsed.success) return [];
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("customer_addresses")
      .select("id, label, address, recipient, is_default")
      .eq("customer_id", parsed.data)
      .order("is_default", { ascending: false })
      .order("created_at");
    if (error) throw error;
    return (data ?? []).map((a) => ({
      id: a.id,
      label: a.label,
      address: a.address,
      recipient: a.recipient,
      isDefault: a.is_default,
    }));
  });
}

// ---------------------------------------------------------------------------
// Tạo đơn / thêm dòng
// ---------------------------------------------------------------------------

/** Tạo đơn (RPC create_sales_order). Quyền: order.create. */
export async function createOrderAction(formData: FormData): Promise<ActionResult<{ id: string }>> {
  const denied = await guard("order.create");
  if (denied) return denied;
  const parsed = createOrderSchema.safeParse({
    customerId: str(formData, "customerId"),
    addressId: str(formData, "addressId"),
    ownerId: str(formData, "ownerId"),
    orderDate: str(formData, "orderDate"),
    channel: str(formData, "channel") || "zalo",
    depositPct: str(formData, "depositPct"),
    note: str(formData, "note"),
    items: parseItemRows(formData),
  });
  if (!parsed.success) return zodFail(parsed.error);
  const v = parsed.data;
  const t = await getT();

  return runAction(async () => {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("create_sales_order", {
      p_customer_id: v.customerId,
      p_address_id: v.addressId as string,
      p_order_date: v.orderDate,
      p_channel: v.channel,
      p_deposit_pct: v.depositPct as number,
      p_note: v.note as string,
      p_items: toRpcItems(v.items),
      p_owner_id: v.ownerId ?? undefined,
    });
    if (error) throw error;
    refresh();
    return { id: data };
  }, t("orders.action.created"));
}

/** Thêm dòng vào đơn có sẵn (RPC add_order_items). Quyền: order.update. */
export async function addItemsAction(formData: FormData): Promise<ActionResult<{ count: number }>> {
  const denied = await guard("order.update");
  if (denied) return denied;
  const parsed = addOrderItemsSchema.safeParse({
    orderId: str(formData, "orderId"),
    items: parseItemRows(formData),
  });
  if (!parsed.success) return zodFail(parsed.error);
  const v = parsed.data;
  const t = await getT();

  return runAction(async () => {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("add_order_items", {
      p_order_id: v.orderId,
      p_items: toRpcItems(v.items),
    });
    if (error) throw error;
    refresh(v.orderId);
    return { count: data };
  }, t("orders.action.itemsAdded"));
}

// ---------------------------------------------------------------------------
// Sửa header / dòng
// ---------------------------------------------------------------------------

/** Sửa header đơn: địa chỉ, kênh, % cọc, ghi chú (khách không đổi). Quyền: order.update. */
export async function updateOrderHeaderAction(formData: FormData): Promise<ActionResult> {
  const denied = await guard("order.update");
  if (denied) return denied;
  const parsed = updateOrderHeaderSchema.safeParse({
    orderId: str(formData, "orderId"),
    addressId: str(formData, "addressId"),
    ownerId: str(formData, "ownerId"),
    channel: str(formData, "channel"),
    depositPct: str(formData, "depositPct"),
    note: str(formData, "note"),
  });
  if (!parsed.success) return zodFail(parsed.error);
  const v = parsed.data;
  const t = await getT();

  return runAction(async () => {
    const supabase = await createClient();
    if (v.addressId) {
      // Địa chỉ phải thuộc khách của đơn.
      const { data: order } = await supabase.from("sales_orders").select("customer_id").eq("id", v.orderId).maybeSingle();
      if (!order) throw new UserError(t("orders.error.orderNotFound"));
      const { data: addr } = await supabase
        .from("customer_addresses")
        .select("id")
        .eq("id", v.addressId)
        .eq("customer_id", order.customer_id)
        .maybeSingle();
      if (!addr) throw new UserError(t("orders.error.addressNotOfCustomer"));
    }
    const update: { address_id: string | null; channel: string; note: string | null; deposit_pct?: number; owner_id?: string } = {
      address_id: v.addressId,
      channel: v.channel,
      note: v.note,
    };
    if (v.ownerId) update.owner_id = v.ownerId;
    if (v.depositPct !== null) update.deposit_pct = v.depositPct;
    const { data, error } = await supabase.from("sales_orders").update(update).eq("id", v.orderId).select("id");
    if (error) throw error;
    if (!data?.length) throw new UserError(t("orders.error.orderNotUpdated"));
    refresh(v.orderId);
  }, t("orders.action.headerUpdated"));
}

/** Sửa dòng: khớp SKU, SL, ghi chú, cờ cần xác nhận. Quyền: order.update. */
export async function updateItemAction(formData: FormData): Promise<ActionResult> {
  const denied = await guard("order.update");
  if (denied) return denied;
  const parsed = updateItemSchema.safeParse({
    itemId: str(formData, "itemId"),
    variantId: str(formData, "variantId"),
    qty: str(formData, "qty"),
    note: str(formData, "note"),
    needsReview: formData.get("needsReview"),
    reviewReason: str(formData, "reviewReason"),
    confirm: formData.get("confirm"),
  });
  if (!parsed.success) return zodFail(parsed.error);
  const v = parsed.data;
  const t = await getT();

  return runAction(async () => {
    const supabase = await createClient();
    const { data: cur, error: curErr } = await supabase
      .from("order_items")
      .select("id, status, sales_order_id, variant_id")
      .eq("id", v.itemId)
      .maybeSingle();
    if (curErr) throw curErr;
    if (!cur) throw new UserError(t("orders.error.itemNotFound"));
    if (!isItemEditable(cur.status)) {
      throw new UserError(t("orders.error.itemLocked"));
    }
    const variantId = v.variantId ?? cur.variant_id;
    if (cur.status !== "WISHLIST" && !variantId) throw new UserError(t("orders.error.itemNeedsVariant"));

    const update: TablesUpdate<"order_items"> = {
      qty: v.qty,
      note: v.note,
      needs_review: v.needsReview,
      review_reason: v.needsReview ? (v.reviewReason ?? "Cần xác nhận") : null,
    };
    if (v.variantId) update.variant_id = v.variantId;
    if (cur.status === "WISHLIST" && v.confirm && variantId) update.status = "CONFIRMED";

    const { data, error } = await supabase.from("order_items").update(update).eq("id", v.itemId).select("id");
    if (error) throw error;
    if (!data?.length) throw new UserError(t("orders.error.itemNotUpdated"));
    refresh(cur.sales_order_id);
  }, t("orders.action.itemUpdated"));
}

// ---------------------------------------------------------------------------
// Trạng thái / đợt / huỷ
// ---------------------------------------------------------------------------

/**
 * Đổi trạng thái hàng loạt (RPC set_order_items_status).
 * Quyền: theo trạng thái đích (STATUS_PERMISSION); CANCELLED/RETURNED bắt buộc lý do.
 */
export async function setItemsStatusAction(formData: FormData): Promise<ActionResult<{ count: number }>> {
  const parsed = setItemsStatusSchema.safeParse({
    itemIds: formData.getAll("ids").filter((x): x is string => typeof x === "string"),
    status: str(formData, "status"),
    note: str(formData, "note"),
  });
  if (!parsed.success) return zodFail(parsed.error);
  const v = parsed.data;

  const t = await getT();
  const perm = STATUS_PERMISSION[v.status as ItemStatusCode];
  if (!perm) return { ok: false, error: t("orders.error.statusSystemOnly") };
  const denied = await guard(perm);
  if (denied) return denied;

  return runAction(async () => {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("set_order_items_status", {
      p_item_ids: v.itemIds,
      p_status: v.status,
      p_note: v.note as string,
    });
    if (error) throw error;
    refresh();
    revalidatePath("/orders/[id]", "page");
    return { count: data };
  }, t("orders.action.statusChanged"));
}

/** Ghi / xoá hạn sử dụng của một mục. Quyền: EXPIRY_PERMISSIONS (RLS kiểm tra lại). */
export async function setItemExpiryAction(formData: FormData): Promise<ActionResult> {
  const t = await getT();
  const parsed = itemExpirySchema.safeParse({ itemId: str(formData, "itemId"), expiryDate: str(formData, "expiryDate") });
  if (!parsed.success) return zodFail(parsed.error);
  const { itemId, expiryDate } = parsed.data;
  return runAction(
    async () => {
      await requireAnyPermission(EXPIRY_PERMISSIONS);
      const supabase = await createClient();
      const { error } = expiryDate
        ? await supabase.from("order_item_expiries").upsert({ order_item_id: itemId, expiry_date: expiryDate })
        : await supabase.from("order_item_expiries").delete().eq("order_item_id", itemId);
      if (error) throw error;
      refresh();
      revalidatePath("/orders/[id]", "page");
      revalidatePath("/");
    },
    expiryDate ? t("orders.expiry.saved") : t("orders.expiry.removed"),
  );
}

/**
 * Ghi nhanh giá mua cho một dòng Đã xác nhận đặt, không cần mở phiếu mua (RPC create_purchase với đúng một dòng).
 * Quyền: purchase.write. Số lượng lấy từ DB, tiền tệ và tỷ giá do DB chốt theo cài đặt hiện hành.
 */
export async function recordItemCostAction(formData: FormData): Promise<ActionResult> {
  const denied = await guard("purchase.write");
  if (denied) return denied;
  const t = await getT();
  const parsed = recordItemCostSchema.safeParse({
    orderItemId: str(formData, "itemId"),
    unitCost: str(formData, "unitCost"),
    vendorId: str(formData, "vendorId"),
    purchaseDate: str(formData, "purchaseDate"),
  });
  if (!parsed.success) return zodFail(parsed.error);
  const v = parsed.data;

  return runAction(async () => {
    const supabase = await createClient();
    const { data: item, error: itemError } = await supabase
      .from("v_order_item_details")
      .select("id, qty, status, sales_order_id")
      .eq("id", v.orderItemId)
      .maybeSingle();
    if (itemError) throw itemError;
    if (!item || item.status !== "CONFIRMED") throw new UserError(t("orders.recordCost.notConfirmed"));
    const { error } = await supabase.rpc("create_purchase", {
      p_vendor_id: v.vendorId,
      // Ngày mua mặc định theo giờ Nhật, như form Đi mua.
      p_purchase_date: v.purchaseDate ?? new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Tokyo" }),
      p_note: null,
      p_items: [{ order_item_id: item.id, qty: item.qty, unit_cost: v.unitCost }],
      p_currency: formCostCurrency(formData),
    });
    if (error) throw error;
    refresh(item.sales_order_id ?? undefined);
    revalidatePath("/purchases");
    revalidatePath("/quotes");
  }, t("orders.recordCost.saved"));
}

/** Gán dòng vào đợt hoặc gỡ (batchId rỗng). Quyền: batch.write. */
export async function assignBatchAction(formData: FormData): Promise<ActionResult<{ count: number }>> {
  const denied = await guard("batch.write");
  if (denied) return denied;
  const parsed = assignBatchSchema.safeParse({
    itemIds: formData.getAll("ids").filter((x): x is string => typeof x === "string"),
    batchId: str(formData, "batchId"),
  });
  if (!parsed.success) return zodFail(parsed.error);
  const v = parsed.data;
  const t = await getT();

  return runAction(
    async () => {
      const supabase = await createClient();
      const { data, error } = await supabase.rpc("assign_items_to_batch", {
        p_item_ids: v.itemIds,
        p_batch_id: v.batchId as string,
      });
      if (error) throw error;
      refresh();
      revalidatePath("/orders/[id]", "page");
      return { count: data };
    },
    v.batchId ? t("orders.action.assigned") : t("orders.action.unassigned"),
  );
}

/** Huỷ cả đơn: huỷ mọi dòng còn huỷ được, kèm lý do. Quyền: order.cancel. */
export async function cancelOrderAction(formData: FormData): Promise<ActionResult> {
  const denied = await guard("order.cancel");
  if (denied) return denied;
  const parsed = cancelOrderSchema.safeParse({ orderId: str(formData, "orderId"), note: str(formData, "note") });
  if (!parsed.success) return zodFail(parsed.error);
  const v = parsed.data;
  const t = await getT();

  return runAction(async () => {
    const supabase = await createClient();
    const { data: items, error } = await supabase
      .from("order_items")
      .select("id, status")
      .eq("sales_order_id", v.orderId);
    if (error) throw error;
    const plan = planCancelOrder(items ?? []);
    if (plan.blocking.length > 0) {
      throw new UserError(t("orders.error.cancelBlocked", { n: plan.blocking.length }));
    }
    if (plan.cancellableIds.length === 0) {
      // Đơn chưa có mục nào (hoặc mọi mục đã huỷ / chuyển khách): huỷ thẳng ở đầu đơn.
      const { data, error: updErr } = await supabase
        .from("sales_orders")
        .update({ status: "CANCELLED" })
        .eq("id", v.orderId)
        .eq("status", "OPEN")
        .select("id");
      if (updErr) throw updErr;
      if (!data?.length) throw new UserError(t("orders.error.cancelNothing"));
      refresh(v.orderId);
      return;
    }
    const { error: rpcErr } = await supabase.rpc("set_order_items_status", {
      p_item_ids: plan.cancellableIds,
      p_status: "CANCELLED",
      p_note: v.note,
    });
    if (rpcErr) throw rpcErr;
    refresh(v.orderId);
  }, t("orders.action.cancelled"));
}

/** Xoá hẳn đơn đã huỷ khỏi DB (RPC delete_cancelled_order). Quyền: order.delete. */
export async function deleteOrderAction(formData: FormData): Promise<ActionResult> {
  const denied = await guard("order.delete");
  if (denied) return denied;
  const parsed = deleteOrderSchema.safeParse({ orderId: str(formData, "orderId") });
  if (!parsed.success) return zodFail(parsed.error);
  const t = await getT();
  return runAction(async () => {
    const supabase = await createClient();
    const { error } = await supabase.rpc("delete_cancelled_order", { p_order_id: parsed.data.orderId });
    if (error) throw error;
    refresh();
  }, t("orders.action.deleted"));
}

/** Mở lại giá khách đã đồng ý để báo giá lại (RPC reopen_item_price). Quyền: quote.write. */
export async function reopenPriceAction(formData: FormData): Promise<ActionResult> {
  const denied = await guard("quote.write");
  if (denied) return denied;
  const parsed = reopenPriceSchema.safeParse({ itemId: str(formData, "itemId"), orderId: str(formData, "orderId") });
  if (!parsed.success) return zodFail(parsed.error);
  const t = await getT();
  return runAction(async () => {
    const supabase = await createClient();
    const { error } = await supabase.rpc("reopen_item_price", { p_item_id: parsed.data.itemId });
    if (error) throw error;
    refresh(parsed.data.orderId);
    revalidatePath("/quotes");
  }, t("orders.action.priceReopened"));
}

/** Trả về ActionResult lỗi nếu thiếu quyền, ngược lại null. */
async function guard(perm: Parameters<typeof requirePermission>[0]): Promise<ActionResult<never> | null> {
  try {
    await requirePermission(perm);
    return null;
  } catch (e) {
    const r = await runAction<never>(async () => {
      throw e;
    });
    return r as ActionResult<never>;
  }
}

