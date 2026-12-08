import { ShoppingBag } from "lucide-react";
import { AccessDenied } from "@/components/layout/access-denied";
import { getSessionUser } from "@/components/layout/session";
import { Alert } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { can } from "@/lib/auth";
import { DEFAULT_FX_RATE } from "@/lib/finance";
import { createClient } from "@/lib/supabase/server";
import { lineDisplayName } from "../../quotes/_lib/quote-logic";
import { groupByProduct, type PurchasableLine } from "../_lib/purchase-logic";
import { PurchaseForm } from "./purchase-form";

export async function NewPurchaseContent() {
  const user = await getSessionUser();
  if (!can(user, "purchase.write")) return <AccessDenied />;

  const supabase = await createClient();
  const [itemsRes, vendorsRes, fxRes] = await Promise.all([
    supabase
      .from("v_order_item_details")
      .select("id, so_number, customer_name, product_name, variant_label, requested_text, variant_id, qty, line_no")
      .eq("status", "CONFIRMED")
      .order("so_number")
      .order("line_no"),
    supabase.from("vendors").select("id, name").eq("is_active", true).order("name"),
    supabase.from("app_settings").select("value").eq("key", "fx_rate_jpy_vnd").maybeSingle(),
  ]);
  if (itemsRes.error || vendorsRes.error) {
    return <Alert variant="error">Không tải được danh sách cần mua.</Alert>;
  }

  const rows = itemsRes.data ?? [];
  const variantIds = [...new Set(rows.map((r) => r.variant_id).filter((v): v is string => !!v))];
  const refCost = new Map<string, number | null>();
  if (variantIds.length > 0) {
    // Giá vốn tham khảo chỉ đọc qua hàm có kiểm tra finance.view_cost (cột bị khoá ở DB).
    const { data } = await supabase.rpc("variant_ref_costs", { p_variant_ids: variantIds });
    for (const v of data ?? []) refCost.set(v.variant_id, v.ref_cost_jpy);
  }

  const lines: PurchasableLine[] = rows.map((r) => {
    const name = lineDisplayName(r.product_name, r.variant_label, r.requested_text);
    return {
      id: r.id,
      soNumber: r.so_number,
      customerName: r.customer_name ?? "Khách chưa rõ",
      groupKey: r.variant_id ?? `text:${name}`,
      name,
      qty: r.qty,
      refCostJpy: r.variant_id ? (refCost.get(r.variant_id) ?? null) : null,
    };
  });

  if (lines.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={ShoppingBag}
          title="Không có dòng nào cần mua"
          description="Dòng hàng ở trạng thái Đã chốt sẽ hiện ở đây."
        />
      </Card>
    );
  }

  const fx = Number(fxRes.data?.value);
  const fxRate = Number.isFinite(fx) && fx > 0 ? fx : DEFAULT_FX_RATE;
  // Ngày mua mặc định theo giờ Nhật.
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Tokyo" });

  return (
    <PurchaseForm
      groups={groupByProduct(lines)}
      vendors={vendorsRes.data ?? []}
      fxRate={fxRate}
      today={today}
      canSettings={can(user, "settings.fx")}
      canMarkOutOfStock={can(user, "status.jp")}
    />
  );
}
