import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { ReportItem } from "./profit";

const PAGE = 1000;

const COLUMNS =
  "id, order_date, variant_id, product_name, brand_name, batch_id, batch_code, so_number, sales_order_id, line_no, requested_text, qty, status, price_status, needs_review, is_complete, line_amount_vnd, revenue_vnd, total_cost_vnd, gross_profit_vnd, unit_cost_vnd, est_unit_shipping_vnd, est_unit_packing_vnd";

/** Mọi dòng đơn cho báo cáo (đọc theo trang vì PostgREST giới hạn 1000 dòng/lần). */
export async function loadReportItems(fromDate?: string): Promise<ReportItem[]> {
  const supabase = await createClient();
  const out: ReportItem[] = [];
  for (let from = 0; ; from += PAGE) {
    let q = supabase.from("v_order_item_details").select(COLUMNS).order("id").range(from, from + PAGE - 1);
    if (fromDate) q = q.gte("order_date", fromDate);
    const { data, error } = await q;
    if (error) throw error;
    out.push(...((data ?? []) as ReportItem[]));
    if ((data ?? []).length < PAGE) return out;
  }
}

export type VariantInfo = { productId: string; category: string | null };

export async function loadVariantInfo(): Promise<Map<string, VariantInfo>> {
  const supabase = await createClient();
  const out = new Map<string, VariantInfo>();
  type Row = { id: string; product_id: string; products: { categories: { name: string } | null } | null };
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from("product_variants")
      .select("id, product_id, products(categories(name))")
      .order("id")
      .range(from, from + PAGE - 1);
    if (error) throw error;
    const rows = (data ?? []) as unknown as Row[];
    for (const r of rows) out.set(r.id, { productId: r.product_id, category: r.products?.categories?.name ?? null });
    if (rows.length < PAGE) return out;
  }
}
