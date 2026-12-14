import { ShoppingBag } from "lucide-react";
import { AccessDenied } from "@/components/layout/access-denied";
import { getSessionUser } from "@/components/layout/session";
import { Alert } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { getT } from "@/i18n/server";
import { can } from "@/lib/auth";
import { DEFAULT_FX_RATE } from "@/lib/finance";
import { recordCurrency } from "@/lib/cost-currency";
import { getCostCurrency } from "@/lib/settings";
import { createClient } from "@/lib/supabase/server";
import { lineDisplayName } from "../../quotes/_lib/quote-logic";
import { groupByProduct, parsePurchasePreset, type PurchasableLine } from "../_lib/purchase-logic";
import { PurchaseForm } from "./purchase-form";


type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export async function NewPurchaseContent({ searchParams }: { searchParams: SearchParams }) {
  const [user, sp, t] = await Promise.all([getSessionUser(), searchParams, getT()]);
  const preset = parsePurchasePreset(sp);
  if (!can(user, "purchase.write")) return <AccessDenied />;

  const supabase = await createClient();
  const [currency, itemsRes, vendorsRes, fxRes] = await Promise.all([
    getCostCurrency(),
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
    return <Alert variant="error">{t("purchases.new.errLoad")}</Alert>;
  }

  const rows = itemsRes.data ?? [];
  const variantIds = [...new Set(rows.map((r) => r.variant_id).filter((v): v is string => !!v))];
  const refCost = new Map<string, number | null>();
  if (variantIds.length > 0) {
    // Giá vốn tham khảo chỉ đọc qua hàm có kiểm tra finance.view_cost (cột bị khoá ở DB).
    const { data } = await supabase.rpc("variant_ref_costs", { p_variant_ids: variantIds });
    // Chỉ điền sẵn khi giá tham khảo cùng tiền tệ với chế độ hiện hành (giá cũ không có tiền tệ = JPY).
    for (const v of data ?? []) {
      if (recordCurrency(v.ref_cost_currency, "JPY") === currency) refCost.set(v.variant_id, v.ref_cost_jpy);
    }
  }

  // Giá lần gần nhất ở cửa hàng được chọn sẵn (từ Danh sách đi mua) ưu tiên hơn giá tham khảo.
  const lastAtVendor = new Map<string, number>();
  if (preset.vendorId && variantIds.length > 0 && can(user, "finance.view_cost")) {
    const { data } = await supabase
      .from("v_variant_vendor_history")
      .select("variant_id, last_unit_cost_jpy, cost_currency")
      .eq("vendor_id", preset.vendorId)
      .in("variant_id", variantIds);
    for (const r of data ?? []) {
      // Chỉ điền sẵn khi cùng tiền tệ với chế độ hiện hành, tránh điền 1.980 ¥ vào ô ₫.
      if (r.variant_id && r.last_unit_cost_jpy != null && recordCurrency(r.cost_currency, currency) === currency) lastAtVendor.set(r.variant_id, r.last_unit_cost_jpy);
    }
  }

  const lines: PurchasableLine[] = rows.map((r) => {
    const name = lineDisplayName(r.product_name, r.variant_label, r.requested_text);
    return {
      id: r.id,
      soNumber: r.so_number,
      customerName: r.customer_name ?? t("purchases.new.unknownCustomer"),
      groupKey: r.variant_id ?? `text:${name}`,
      name,
      qty: r.qty,
      refCostJpy: r.variant_id ? (lastAtVendor.get(r.variant_id) ?? refCost.get(r.variant_id) ?? null) : null,
    };
  });

  if (lines.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={ShoppingBag}
          title={t("purchases.new.emptyTitle")}
          description={t("purchases.new.emptyBody")}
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
      currency={currency}
      today={today}
      canSettings={can(user, "settings.fx")}
      canMarkOutOfStock={can(user, "status.jp")}
      initialVendorId={(vendorsRes.data ?? []).some((v) => v.id === preset.vendorId) ? (preset.vendorId ?? "") : ""}
      initialSelectedIds={preset.orderItemIds.filter((id) => lines.some((l) => l.id === id))}
    />
  );
}
