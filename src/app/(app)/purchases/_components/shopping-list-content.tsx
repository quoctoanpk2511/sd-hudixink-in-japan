import { ShoppingBag } from "lucide-react";
import { AccessDenied } from "@/components/layout/access-denied";
import { getSessionUser } from "@/components/layout/session";
import { Alert } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { getT } from "@/i18n/server";
import { can } from "@/lib/auth";
import { recordCurrency } from "@/lib/cost-currency";
import { getCostCurrency } from "@/lib/settings";
import { createClient } from "@/lib/supabase/server";
import { lineDisplayName } from "../../quotes/_lib/quote-logic";
import { buildShoppingList, type PurchaseHistoryEntry } from "../_lib/purchase-logic";
import { ShoppingList, type ShoppingLine } from "./shopping-list";

/** Danh sách đi mua: dòng Đã chốt, gom theo nơi từng mua (lịch sử phiếu mua). */
export async function ShoppingListContent() {
  const [user, t] = await Promise.all([getSessionUser(), getT()]);
  if (!can(user, "purchase.write")) return <AccessDenied />;
  const canCost = can(user, "finance.view_cost");

  const supabase = await createClient();
  const mode = await getCostCurrency();
  const itemsRes = await supabase
    .from("v_order_item_details")
    .select("id, so_number, customer_name, product_name, variant_label, requested_text, variant_id, qty")
    .eq("status", "CONFIRMED")
    .order("so_number")
    .order("line_no");
  if (itemsRes.error) return <Alert variant="error">{t("purchases.new.errLoad")}</Alert>;

  const rows = itemsRes.data ?? [];
  if (rows.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={ShoppingBag}
          title={t("purchases.shopping.emptyTitle")}
          description={t("purchases.shopping.emptyBody")}
        />
      </Card>
    );
  }

  const variantIds = [...new Set(rows.map((r) => r.variant_id).filter((v): v is string => !!v))];
  const history: PurchaseHistoryEntry[] = [];
  if (variantIds.length > 0) {
    // Gom sẵn ở DB (mỗi biến thể × người bán một dòng): không bị cắt ở giới hạn 1000 dòng của PostgREST.
    // Giá đã là NULL ở DB khi thiếu finance.view_cost.
    const { data, error } = await supabase
      .from("v_variant_vendor_history")
      .select("variant_id, vendor_id, vendor_name, last_unit_cost_jpy, cost_currency, last_purchase_date, times_bought")
      .in("variant_id", variantIds);
    if (error) return <Alert variant="error">{t("purchases.shopping.errHistory")}</Alert>;
    for (const r of data ?? []) {
      if (!r.variant_id || !r.vendor_id || !r.last_purchase_date) continue;
      history.push({
        variantId: r.variant_id,
        vendorId: r.vendor_id,
        vendorName: r.vendor_name ?? t("term.vendor"),
        unitCostJpy: canCost ? r.last_unit_cost_jpy : null,
        currency: recordCurrency(r.cost_currency, mode),
        purchaseDate: r.last_purchase_date,
        timesBought: r.times_bought ?? 1,
      });
    }
  }

  const lines: ShoppingLine[] = rows.map((r) => {
    const name = lineDisplayName(r.product_name, r.variant_label, r.requested_text);
    return {
      id: r.id,
      soNumber: r.so_number,
      customerName: r.customer_name ?? t("purchases.new.unknownCustomer"),
      variantId: r.variant_id,
      groupKey: r.variant_id ?? `text:${name}`,
      name,
      qty: r.qty,
    };
  });

  return <ShoppingList vendors={buildShoppingList(lines, history)} />;
}
