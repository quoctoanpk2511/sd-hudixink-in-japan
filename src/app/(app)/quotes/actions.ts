"use server";

import { revalidatePath } from "next/cache";
import { getT } from "@/i18n/server";
import { requirePermission } from "@/lib/auth";
import { runAction, zodFail, type ActionResult } from "@/lib/action-result";
import { quoteItemsSchema, respondQuoteSchema } from "@/lib/schemas/quote";
import { createClient } from "@/lib/supabase/server";
import type { Permission } from "@/lib/permissions";
import { buildOrderQuoteText, lineDisplayName, parseQuoteForm, parseRespondForm } from "./_lib/quote-logic";

export type QuoteActionData = { count: number; text: string };

type Failure = Extract<ActionResult, { ok: false }>;

async function guard(permission: Permission): Promise<Failure | null> {
  const r = await runAction(() => requirePermission(permission));
  return r.ok ? null : r;
}

function refresh() {
  revalidatePath("/quotes");
  revalidatePath("/orders");
}

/** Báo giá một hoặc nhiều dòng (RPC quote_order_items). Trả về nội dung báo giá để sao chép. */
export async function quoteItemsAction(
  _prev: ActionResult<QuoteActionData> | null,
  formData: FormData,
): Promise<ActionResult<QuoteActionData>> {
  const denied = await guard("quote.write");
  if (denied) return denied;

  const parsed = quoteItemsSchema.safeParse(parseQuoteForm(formData));
  if (!parsed.success) return zodFail(parsed.error);
  const { items } = parsed.data;
  const t = await getT();

  return runAction(async () => {
    const supabase = await createClient();
    const { data: count, error } = await supabase.rpc("quote_order_items", {
      p_items: items.map((i) => ({ order_item_id: i.orderItemId, unit_price_vnd: i.unitPriceVnd })),
    });
    if (error) throw error;
    refresh();

    // Nội dung sao chép: các dòng vừa báo giá, gom theo đơn (giá vừa đặt).
    let text = "";
    const { data: rows } = await supabase
      .from("v_order_item_details")
      .select("id, sales_order_id, so_number, customer_name, product_name, variant_label, requested_text, qty, unit_price_vnd, line_no")
      .in("id", items.map((i) => i.orderItemId))
      .order("line_no");
    if (rows && rows.length > 0) {
      const byOrder = new Map<string, typeof rows>();
      for (const r of rows) byOrder.set(r.sales_order_id, [...(byOrder.get(r.sales_order_id) ?? []), r]);
      text = [...byOrder.values()]
        .map((lines) =>
          buildOrderQuoteText(
            lines[0].customer_name ?? "Quý khách",
            lines[0].so_number,
            lines.map((l) => ({
              name: lineDisplayName(l.product_name, l.variant_label, l.requested_text),
              qty: l.qty,
              unitPrice: l.unit_price_vnd,
            })),
          ),
        )
        .filter(Boolean)
        .join("\n\n");
    }
    return { count: Number(count ?? items.length), text };
  }, t("quotes.action.quoted"));
}

/** Ghi nhận khách đồng ý / từ chối (RPC respond_quote). */
export async function respondQuoteAction(
  _prev: ActionResult<{ count: number }> | null,
  formData: FormData,
): Promise<ActionResult<{ count: number }>> {
  const denied = await guard("quote.accept");
  if (denied) return denied;

  const t = await getT();
  const form = parseRespondForm(formData);
  if (!form) return { ok: false, error: t("quotes.action.invalid") };
  const parsed = respondQuoteSchema.safeParse(form);
  if (!parsed.success) return zodFail(parsed.error);
  const { itemIds, accepted, note } = parsed.data;

  return runAction(
    async () => {
      const supabase = await createClient();
      const { data: count, error } = await supabase.rpc("respond_quote", {
        p_item_ids: itemIds,
        p_accepted: accepted,
        p_note: note ?? undefined,
      });
      if (error) throw error;
      refresh();
      return { count: Number(count ?? itemIds.length) };
    },
    accepted ? t("quotes.action.accepted") : t("quotes.action.rejected"),
  );
}
