import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil } from "lucide-react";
import { getT } from "@/i18n/server";
import { can, type CurrentUser } from "@/lib/auth";
import { formatCost, recordCurrency } from "@/lib/cost-currency";
import { formatDate, formatPercent, formatVND } from "@/lib/format";
import { getCostCurrency } from "@/lib/settings";
import { loadProfileNames } from "@/lib/owners";
import { Alert } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { CopyButton } from "@/components/data/copy-button";
import { DataList, type DataColumn } from "@/components/data/data-list";
import { ORDER_CHANNEL_CODES, formatQty, todayISO } from "../../orders/_lib/order-logic";
import { EDIT_RULE, loadQuotation } from "../_lib/load-quotation";
import { buildQuotationText, isQuotationExpired, isQuotationStatus, QUOTATION_TONE, quotationActions } from "../_lib/quotation";
import { lineDisplayName } from "../_lib/quote-logic";
import { ConvertQuotationButton, QuotationStepButton } from "./quotation-actions-bar";

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-ink-muted">{label}</dt>
      <dd className="mt-0.5 text-sm font-medium break-words text-ink">{children}</dd>
    </div>
  );
}

export async function QuotationDetail({ user, id }: { user: CurrentUser; id: string }) {
  const [t, mode] = await Promise.all([getT(), getCostCurrency()]);
  const loaded = await loadQuotation(id);
  if (!loaded) notFound();
  const { quotation: q, items } = loaded;
  type Item = (typeof items)[number];
  const people = await loadProfileNames([q.owner_id, q.created_by]);
  const status = isQuotationStatus(q.status) ? q.status : "DRAFT";
  const allowed = quotationActions(q.status);
  const canWrite = can(user, "quote.write");
  const canAccept = can(user, "quote.accept");
  const showCost = can(user, "finance.view_cost");
  const expired = isQuotationExpired(q.status, q.valid_until, todayISO());
  const name = (i: Item) => lineDisplayName(i.product_name, i.variant_label, i.requested_text ?? "");
  const unpriced = items.filter((i) => !i.has_price).length;
  const unmatched = items.filter((i) => !i.variant_id).length;
  const total = items.reduce((s, i) => s + (i.unit_price_vnd ?? 0) * (i.qty ?? 0), 0);
  const hasPrices = items.some((i) => i.unit_price_vnd != null);
  const channel = ORDER_CHANNEL_CODES.find((c) => c === q.channel);
  const text = buildQuotationText({
    customerName: q.customers?.name ?? "Quý khách",
    qtNumber: q.qt_number,
    validUntil: q.valid_until,
    lines: items.map((i) => ({ name: name(i), qty: i.qty ?? 0, unitPrice: i.unit_price_vnd })),
  });

  const columns: DataColumn<Item>[] = [
    { key: "no", header: "#", className: "w-10", hideOnMobile: true, cell: (r) => <span className="text-ink-muted">{r.line_no}</span> },
    {
      key: "name",
      header: t("orders.customerText"),
      primary: true,
      cell: (r) => (
        <div className="min-w-0">
          <p className="font-medium text-ink">{r.requested_text}</p>
          {r.product_name ? (
            <p className="text-xs text-ink-muted">{[name(r), r.variant_sku].filter(Boolean).join(" · ")}</p>
          ) : (
            <p className="text-xs text-yamabuki-ink">{t("orders.unmatchedSku")}</p>
          )}
          {r.note ? <p className="mt-0.5 text-xs text-ink-muted">{t("orders.noteLine", { note: r.note })}</p> : null}
          {q.status === "CONVERTED" && r.accepted === false ? (
            <p className="mt-0.5 text-xs text-shu-ink">{t("quotes.qt.itemDeclined")}</p>
          ) : null}
        </div>
      ),
    },
    { key: "qty", header: t("orders.qtyShort"), align: "right", cell: (r) => formatQty(r.qty) },
    ...(showCost
      ? [
          {
            key: "cost",
            header: t("quotes.qt.estCost"),
            align: "right" as const,
            cell: (r: Item) => (r.est_unit_cost_jpy != null ? formatCost(r.est_unit_cost_jpy, recordCurrency(r.cost_currency, mode)) : "—"),
          },
        ]
      : []),
    {
      key: "price",
      header: t("quotes.qt.price"),
      align: "right",
      cell: (r) =>
        r.unit_price_vnd != null ? (
          formatVND(r.unit_price_vnd)
        ) : r.has_price ? (
          <span className="text-ink-muted">{t("common.hidden")}</span>
        ) : (
          <span className="text-yamabuki-ink">{t("quotes.qt.noPrice")}</span>
        ),
    },
    {
      key: "amount",
      header: t("quotes.qt.amount"),
      align: "right",
      cell: (r) => (r.unit_price_vnd != null ? formatVND(r.unit_price_vnd * (r.qty ?? 0)) : "—"),
    },
  ];

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="gap-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 space-y-2">
              <h2 className="font-serif text-xl font-semibold text-ink">{q.qt_number}</h2>
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge tone={QUOTATION_TONE[status]} label={t(`enums.quotationStatus.${status}`)} />
                {expired ? <StatusBadge tone="yamabuki" label={t("quotes.qt.expired")} /> : null}
                {q.sales_order_id ? (
                  <Link
                    href={`/orders/${q.sales_order_id}`}
                    className="inline-flex min-h-11 items-center text-sm font-medium text-primary underline-offset-4 hover:underline lg:min-h-0"
                  >
                    {t("quotes.order", { so: q.sales_orders?.so_number ?? "" })}
                  </Link>
                ) : null}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {allowed.convert && canAccept && can(user, "order.create") ? (
                <ConvertQuotationButton
                  quotationId={q.id}
                  expired={expired}
                  items={items.map((i) => ({
                    id: i.id!,
                    name: name(i),
                    qty: formatQty(i.qty),
                    amount: i.unit_price_vnd != null ? i.unit_price_vnd * (i.qty ?? 0) : null,
                    ready: !!i.variant_id && !!i.has_price,
                  }))}
                />
              ) : null}
              {text ? <CopyButton text={text} label={t("quotes.copy")} /> : null}
              {allowed.send && canWrite ? <QuotationStepButton quotationId={q.id} step="send" /> : null}
              {allowed.reopen && canWrite ? <QuotationStepButton quotationId={q.id} step="reopen" /> : null}
              {allowed.edit && can(user, EDIT_RULE) ? (
                <Link href={`/quotes/${q.id}/edit`} className={buttonVariants({ variant: "outline" })}>
                  <Pencil aria-hidden="true" />
                  {t("common.edit")}
                </Link>
              ) : null}
              {allowed.reject && canAccept ? <QuotationStepButton quotationId={q.id} step="reject" /> : null}
              {allowed.cancel && canWrite ? <QuotationStepButton quotationId={q.id} step="cancel" /> : null}
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <dl className="grid gap-x-6 gap-y-4 border-t border-line pt-4 sm:grid-cols-2 lg:grid-cols-4">
            <Fact label={t("term.customer")}>
              {q.customers?.name ?? "—"}
              <span className="block text-xs font-normal text-ink-muted">
                {[q.customers?.code, q.customers?.phone].filter(Boolean).join(" · ")}
              </span>
            </Fact>
            <Fact label={t("quotes.qt.date")}>
              {formatDate(q.quote_date)}
              {channel ? ` · ${t(`enums.channel.${channel}`)}` : ""}
            </Fact>
            <Fact label={t("quotes.qt.validUntil")}>{q.valid_until ? formatDate(q.valid_until) : "—"}</Fact>
            <Fact label={t("orders.detail.depositPct")}>{formatPercent(q.deposit_pct / 100, 0)}</Fact>
            <Fact label={t("orders.detail.owner")}>{(q.owner_id && people.get(q.owner_id)) || "—"}</Fact>
            <Fact label={t("orders.detail.creator")}>{(q.created_by && people.get(q.created_by)) || "—"}</Fact>
            <Fact label={t("quotes.qt.total")}>{hasPrices ? formatVND(total) : "—"}</Fact>
            {q.status_note ? <Fact label={t("quotes.qt.statusNote")}>{q.status_note}</Fact> : null}
            {q.note ? (
              <div className="sm:col-span-2 lg:col-span-4">
                <Fact label={t("common.note")}>{q.note}</Fact>
              </div>
            ) : null}
          </dl>
          {allowed.convert && (unpriced > 0 || unmatched > 0) ? (
            <Alert variant="warning">
              {[
                unmatched > 0 ? t("quotes.qt.unmatchedCount", { n: unmatched }) : null,
                unpriced > 0 ? t("quotes.qt.unpricedCount", { n: unpriced }) : null,
              ]
                .filter(Boolean)
                .join(" ")}
            </Alert>
          ) : null}
        </CardContent>
      </Card>
      <DataList columns={columns} rows={items} rowKey={(r) => r.id!} caption={t("quotes.qt.caption", { no: q.qt_number })} />
    </div>
  );
}
