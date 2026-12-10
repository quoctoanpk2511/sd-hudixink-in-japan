import Link from "next/link";
import type { ReactNode } from "react";
import { Workflow } from "lucide-react";
import { getT } from "@/i18n/server";
import { can, type CurrentUser } from "@/lib/auth";
import { formatDate, formatVND } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { flowState, summarizeFlow, type FlowState } from "../_lib/doc-flow";

const TONE = { none: "neutral", partial: "yamabuki", done: "matcha" } as const;
const LINK = "inline-flex min-h-11 items-center font-medium text-primary underline-offset-4 hover:underline lg:min-h-0";

type Props = {
  user: CurrentUser;
  order: { id: string; so_number: string; order_date: string; customer_id: string };
  items: { id: string; status: string; price_status: string; batch_id: string | null; batch_code: string | null }[];
};

/** Luồng chứng từ của đơn (SAP Document Flow): đơn → mua → báo giá → chuyến hàng → giao → thu tiền. */
export async function DocumentFlow({ user, order, items }: Props) {
  const t = await getT();
  const supabase = await createClient();
  const f = summarizeFlow(items);
  const ids = items.map((i) => i.id);
  const canPurchase = can(user, { anyOf: ["purchase.write", "finance.view_cost"] });
  const canPay = can(user, "payment.read");

  const [poRes, payRes] = await Promise.all([
    canPurchase && ids.length
      ? supabase.from("purchase_items").select("purchases!inner(id, po_number, purchase_date, status)").in("order_item_id", ids)
      : null,
    canPay
      ? supabase
          .from("payment_allocations")
          .select("amount_vnd, payments!inner(id, kind, paid_at, status)")
          .eq("sales_order_id", order.id)
          .eq("payments.status", "POSTED")
      : null,
  ]);
  if (poRes?.error) throw poRes.error;
  if (payRes?.error) throw payRes.error;

  type Po = { id: string; po_number: string; purchase_date: string; status: string };
  const pos = new Map<string, Po>();
  for (const r of (poRes?.data ?? []) as unknown as { purchases: Po }[]) {
    if (r.purchases.status !== "CANCELLED") pos.set(r.purchases.id, r.purchases);
  }
  type Pay = { amount_vnd: number; payments: { id: string; kind: string; paid_at: string } };
  const pays = ((payRes?.data ?? []) as unknown as Pay[]).sort((a, b) => a.payments.paid_at.localeCompare(b.payments.paid_at));
  const kinds = ["deposit", "payment", "refund"] as const;
  const kindLabel = (k: string) => {
    const known = kinds.find((x) => x === k);
    return known ? t(`enums.paymentKind.${known}`) : k;
  };

  const progress = (n: number) => t("orders.flow.progress", { n, total: f.total });
  const steps: { key: string; title: string; state: FlowState; badge: string; body?: ReactNode }[] = [
    {
      key: "so",
      title: t("term.salesOrder"),
      state: "done",
      badge: formatDate(order.order_date),
      body: <span className="font-medium">{order.so_number}</span>,
    },
    {
      key: "po",
      title: t("term.purchaseOrder"),
      state: flowState(f.bought, f.total),
      badge: progress(f.bought),
      body: [...pos.values()].map((p) => (
        <li key={p.id}>
          {can(user, "purchase.write") ? (
            <Link href={`/purchases/${p.id}`} className={LINK}>
              {p.po_number}
            </Link>
          ) : (
            p.po_number
          )}{" "}
          <span className="text-xs text-ink-muted">{formatDate(p.purchase_date)}</span>
        </li>
      )),
    },
    {
      key: "quote",
      title: t("term.quotation"),
      state: flowState(f.accepted, f.total),
      badge: progress(f.quoted),
      body: f.quoted > 0 ? <span className="text-xs text-ink-muted">{t("orders.flow.accepted", { n: f.accepted })}</span> : null,
    },
    {
      key: "shipment",
      title: t("term.shipment"),
      state: flowState(f.shipped, f.total),
      badge: progress(f.shipped),
      body: f.batches.map((b) => (
        <li key={b.id}>
          {can(user, "batch.write") ? (
            <Link href={`/batches/${b.id}`} className={LINK}>
              {b.code}
            </Link>
          ) : (
            b.code
          )}
        </li>
      )),
    },
    { key: "delivery", title: t("orders.flow.delivery"), state: flowState(f.delivered, f.total), badge: progress(f.delivered) },
  ];
  if (canPay) {
    steps.push({
      key: "payment",
      title: t("orders.flow.payment"),
      state: pays.length ? "done" : "none",
      badge: t("orders.flow.count", { n: pays.length }),
      body: pays.map((p) => (
        <li key={p.payments.id}>
          <span className="font-medium tabular-nums">{formatVND(p.amount_vnd)}</span>{" "}
          <span className="text-xs text-ink-muted">
            {kindLabel(p.payments.kind)} · {formatDate(p.payments.paid_at)}
          </span>
        </li>
      )),
    });
  }

  return (
    <section aria-labelledby="flow-title">
      <Card>
        <CardHeader>
          <CardTitle id="flow-title" className="flex items-center gap-2">
            <Workflow aria-hidden="true" className="size-4 text-ink-muted" />
            {t("orders.flow.title")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ol className="grid gap-4 sm:grid-cols-3 xl:grid-cols-6">
            {steps.map((s, i) => (
              <li key={s.key} className="min-w-0 border-l-2 border-line-strong pl-3">
                <p className="text-sm font-medium text-ink">
                  <span className="mr-1 text-ink-muted tabular-nums">{i + 1}.</span>
                  {s.title}
                </p>
                <div className="mt-1">
                  <StatusBadge tone={TONE[s.state]} label={s.badge} />
                </div>
                {Array.isArray(s.body) ? (
                  s.body.length ? <ul className="mt-1 space-y-0.5 text-sm break-words">{s.body}</ul> : null
                ) : s.body ? (
                  <div className="mt-1 text-sm break-words">{s.body}</div>
                ) : null}
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>
    </section>
  );
}
