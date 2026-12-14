"use server";

import { revalidatePath } from "next/cache";
import { getT } from "@/i18n/server";
import { requirePermission } from "@/lib/auth";
import { runAction, zodFail, type ActionResult } from "@/lib/action-result";
import { formCostCurrency } from "@/lib/cost-currency";
import type { Permission } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { convertQuotationSchema, priceHintSchema, quotationSchema, quotationStatusSchema } from "./_lib/schemas";

type Failure = Extract<ActionResult, { ok: false }>;

async function guard(...permissions: Permission[]): Promise<Failure | null> {
  const r = await runAction(async () => {
    for (const p of permissions) await requirePermission(p);
  });
  return r.ok ? null : r;
}

const str = (fd: FormData, key: string) => {
  const v = fd.get(key);
  return typeof v === "string" ? v : "";
};

function refresh(id?: string) {
  revalidatePath("/quotes");
  if (id) revalidatePath(`/quotes/${id}`);
}

function parseJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

/** Tạo / sửa báo giá (RPC save_quotation). Sửa thì báo giá về Nháp. Quyền: quote.write. */
export async function saveQuotationAction(formData: FormData): Promise<ActionResult<{ id: string }>> {
  const denied = await guard("quote.write", "order.read");
  if (denied) return denied;
  const parsed = quotationSchema.safeParse({
    quotationId: str(formData, "quotationId"),
    customerId: str(formData, "customerId"),
    ownerId: str(formData, "ownerId"),
    quoteDate: str(formData, "quoteDate"),
    validUntil: str(formData, "validUntil"),
    channel: str(formData, "channel") || "zalo",
    depositPct: str(formData, "depositPct"),
    note: str(formData, "note"),
    items: parseJson(str(formData, "items")),
  });
  if (!parsed.success) return zodFail(parsed.error);
  const v = parsed.data;
  const t = await getT();
  return runAction(async () => {
    const supabase = await createClient();
    // RPC nhận NULL cho các tham số này; kiểu sinh tự động chưa thể hiện được.
    const { data, error } = await supabase.rpc("save_quotation", {
      p_id: v.quotationId as string,
      p_customer_id: v.customerId,
      p_owner_id: v.ownerId as string,
      p_quote_date: v.quoteDate,
      p_valid_until: v.validUntil as string,
      p_channel: v.channel,
      p_deposit_pct: v.depositPct as number,
      p_note: v.note as string,
      p_items: v.items.map((i) => ({
        requested_text: i.requestedText,
        variant_id: i.variantId,
        qty: i.qty,
        est_unit_cost_jpy: i.estUnitCostJpy,
        unit_price_vnd: i.unitPriceVnd,
        note: i.note,
      })),
      p_currency: formCostCurrency(formData),
    });
    if (error) throw error;
    refresh(data);
    return { id: data };
  }, t("quotes.qt.saved"));
}

/** Gửi khách / khách từ chối / huỷ / mở lại (RPC set_quotation_status). */
export async function setQuotationStatusAction(formData: FormData): Promise<ActionResult> {
  const parsed = quotationStatusSchema.safeParse({
    quotationId: str(formData, "quotationId"),
    status: str(formData, "status"),
    note: str(formData, "note"),
  });
  if (!parsed.success) return zodFail(parsed.error);
  const v = parsed.data;
  const denied = await guard(v.status === "REJECTED" ? "quote.accept" : "quote.write");
  if (denied) return denied;
  const t = await getT();
  return runAction(async () => {
    const supabase = await createClient();
    const { error } = await supabase.rpc("set_quotation_status", {
      p_id: v.quotationId,
      p_status: v.status,
      p_note: v.note ?? undefined,
    });
    if (error) throw error;
    refresh(v.quotationId);
  }, t("quotes.qt.statusSaved"));
}

/** Khách đồng ý: tạo đơn bán từ các mục được chọn (RPC convert_quotation). */
export async function convertQuotationAction(formData: FormData): Promise<ActionResult<{ orderId: string }>> {
  const denied = await guard("quote.accept", "order.create");
  if (denied) return denied;
  const parsed = convertQuotationSchema.safeParse({
    quotationId: str(formData, "quotationId"),
    itemIds: formData.getAll("itemIds").map(String),
    note: str(formData, "note"),
  });
  if (!parsed.success) return zodFail(parsed.error);
  const v = parsed.data;
  const t = await getT();
  return runAction(async () => {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("convert_quotation", {
      p_id: v.quotationId,
      p_item_ids: v.itemIds,
      p_note: v.note ?? undefined,
    });
    if (error) throw error;
    refresh(v.quotationId);
    revalidatePath("/orders");
    return { orderId: data };
  }, t("quotes.qt.converted"));
}

export type PriceHint = { refCostJpy: number | null; suggested: number | null; last: number | null };

/** Giá gợi ý cho một mục báo giá (RPC quotation_price_hint). Quyền: quote.write. */
export async function quotationHintAction(input: {
  customerId: string;
  variantId: string;
  costJpy: string;
}): Promise<ActionResult<PriceHint | null>> {
  const denied = await guard("quote.write");
  if (denied) return denied;
  const parsed = priceHintSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const v = parsed.data;
  return runAction(async () => {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("quotation_price_hint", {
      p_customer_id: v.customerId,
      p_variant_id: v.variantId,
      p_cost_jpy: v.costJpy ?? undefined,
    });
    if (error) throw error;
    const r = data?.[0];
    return r ? { refCostJpy: r.ref_cost_jpy, suggested: r.suggested_unit_price_vnd, last: r.last_price_vnd } : null;
  });
}
