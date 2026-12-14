import { notFound } from "next/navigation";
import { z } from "zod";
import { DataList } from "@/components/data/data-list";
import { AccessDenied } from "@/components/layout/access-denied";
import { getSessionUser } from "@/components/layout/session";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent } from "@/components/ui/card";
import { getT } from "@/i18n/server";
import { can } from "@/lib/auth";
import { costVndPerUnit } from "@/lib/finance";
import { costFactor, formatCost, recordCurrency } from "@/lib/cost-currency";
import { formatDate, formatVND } from "@/lib/format";
import { getCostCurrency } from "@/lib/settings";
import { createClient } from "@/lib/supabase/server";
import { purchaseTotalJpy } from "../_lib/purchase-logic";
import { lineDisplayName } from "../../quotes/_lib/quote-logic";
import { CancelPurchaseButton } from "./cancel-purchase-button";
import { PurchaseStatusBadge } from "./purchases-list";

type Line = {
  id: string;
  soNumber: string | null;
  customerName: string | null;
  name: string;
  qty: number;
  unitCostJpy: number | null;
};

export async function PurchaseDetail({ params }: { params: Promise<{ id: string }> }) {
  const [user, t] = await Promise.all([getSessionUser(), getT()]);
  if (!can(user, "purchase.write")) return <AccessDenied />;

  const { id } = await params;
  if (!z.guid().safeParse(id).success) notFound();

  const supabase = await createClient();
  const { data: purchase, error } = await supabase
    .from("purchases")
    .select("id, po_number, purchase_date, fx_rate_jpy_vnd, currency, status, note, vendors(name), purchase_items(id, order_item_id, qty)")
    .eq("id", id)
    .maybeSingle();
  if (error) return <Alert variant="error">{t("purchases.detail.errLoad")}</Alert>;
  if (!purchase) notFound();

  const vendor = (purchase.vendors as unknown as { name: string } | null)?.name ?? "—";
  const items = purchase.purchase_items as { id: string; order_item_id: string | null; qty: number }[];
  // Giá mua đọc qua view (cột đã khoá ở DB); NULL khi thiếu finance.view_cost.
  const { data: costRows, error: costError } = await supabase
    .from("v_purchase_item_costs")
    .select("purchase_item_id, unit_cost_jpy")
    .eq("purchase_id", purchase.id);
  if (costError) return <Alert variant="error">{t("purchases.detail.errCost")}</Alert>;
  const costs = new Map<string, number | null>();
  for (const c of costRows ?? []) if (c.purchase_item_id) costs.set(c.purchase_item_id, c.unit_cost_jpy);
  const orderItemIds = items.map((i) => i.order_item_id).filter((v): v is string => !!v);
  const details = new Map<string, { so_number: string; customer_name: string | null; name: string }>();
  if (orderItemIds.length > 0) {
    const { data } = await supabase
      .from("v_order_item_details")
      .select("id, so_number, customer_name, product_name, variant_label, requested_text")
      .in("id", orderItemIds);
    for (const d of data ?? []) {
      details.set(d.id, {
        so_number: d.so_number,
        customer_name: d.customer_name,
        name: lineDisplayName(d.product_name, d.variant_label, d.requested_text),
      });
    }
  }

  const lines: Line[] = items.map((i) => {
    const d = i.order_item_id ? details.get(i.order_item_id) : undefined;
    return {
      id: i.id,
      soNumber: d?.so_number ?? null,
      customerName: d?.customer_name ?? null,
      name: d?.name ?? "—",
      qty: i.qty,
      unitCostJpy: costs.get(i.id) ?? null,
    };
  });
  const currency = recordCurrency(purchase.currency, await getCostCurrency());
  const isJpy = currency === "JPY";
  const fx = costFactor(currency, purchase.fx_rate_jpy_vnd);
  const totalJpy = purchaseTotalJpy(lines);
  const totalVnd =
    totalJpy == null ? null : lines.reduce((s, l) => s + l.qty * costVndPerUnit(l.unitCostJpy ?? 0, fx), 0);
  const cancelled = purchase.status === "CANCELLED";

  return (
    <div className="space-y-6">
      <Card>
        <CardContent className="space-y-4 pt-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="font-serif text-xl font-semibold tabular-nums">{purchase.po_number}</p>
              <div className="mt-1">
                <PurchaseStatusBadge status={purchase.status} t={t} />
              </div>
            </div>
            {!cancelled ? <CancelPurchaseButton purchaseId={purchase.id} poNumber={purchase.po_number} /> : null}
          </div>
          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <dt className="text-xs text-ink-muted">{t("term.vendor")}</dt>
              <dd className="font-medium">{vendor}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink-muted">{t("purchases.detail.date")}</dt>
              <dd className="font-medium">{formatDate(purchase.purchase_date)}</dd>
            </div>
            {isJpy ? (
              <div>
                <dt className="text-xs text-ink-muted">{t("purchases.detail.fxLocked")}</dt>
                <dd className="font-medium tabular-nums">1 ¥ = {formatVND(fx)}</dd>
              </div>
            ) : null}
            <div>
              <dt className="text-xs text-ink-muted">{t("purchases.detail.total")}</dt>
              <dd className="font-medium tabular-nums">
                {totalJpy == null || totalVnd == null ? (
                  <span className="text-ink-muted">{t("purchases.detail.hiddenCost")}</span>
                ) : (
                  <>
                    {formatCost(totalJpy, currency)}
                    {isJpy ? <span className="text-ink-muted"> ≈ {formatVND(totalVnd)}</span> : null}
                  </>
                )}
              </dd>
            </div>
          </dl>
          {purchase.note ? <p className="border-t border-line pt-3 text-sm whitespace-pre-wrap">{purchase.note}</p> : null}
        </CardContent>
      </Card>

      <DataList
        caption={t("purchases.detail.caption")}
        rows={lines}
        rowKey={(l) => l.id}
        columns={[
          { key: "name", header: t("term.material"), primary: true, cell: (l) => l.name },
          { key: "so", header: t("purchases.detail.colOrder"), cell: (l) => <span className="tabular-nums">{l.soNumber ?? "—"}</span> },
          { key: "cust", header: t("term.customer"), cell: (l) => l.customerName ?? "—" },
          { key: "qty", header: t("purchases.detail.colQty"), align: "right", cell: (l) => l.qty },
          { key: "jpy", header: t("purchases.detail.colPrice"), align: "right", cell: (l) => (l.unitCostJpy == null ? "—" : formatCost(l.unitCostJpy, currency)) },
          ...(isJpy
            ? [
                {
                  key: "vnd",
                  header: t("purchases.detail.colVnd"),
                  align: "right" as const,
                  cell: (l: Line) => (l.unitCostJpy == null ? "—" : formatVND(l.qty * costVndPerUnit(l.unitCostJpy, fx))),
                },
              ]
            : []),
        ]}
      />
    </div>
  );
}
