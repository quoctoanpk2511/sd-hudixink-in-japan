import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, Plus, ScrollText } from "lucide-react";
import { AccessDenied } from "@/components/layout/access-denied";
import { DetailPageSkeleton } from "@/components/layout/page-skeletons";
import { PageHeader } from "@/components/layout/page-header";
import { getSessionUser } from "@/components/layout/session";
import { CopyButton } from "@/components/data/copy-button";
import { DataList, type DataColumn } from "@/components/data/data-list";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { StatCard } from "@/components/ui/stat-card";
import { getT } from "@/i18n/server";
import { can } from "@/lib/auth";
import { BALANCE_RULE } from "@/lib/permissions";
import { formatDate, formatVND } from "@/lib/format";
import { buildReminderText, paymentTransferContent, withRunningBalance, type LedgerKind } from "@/lib/receivables";
import { getBankSettings } from "@/lib/settings";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "../../products/_lib/form-data";
import { agingOf } from "../_components/aging";
import { PaymentQrButton } from "../_components/payment-qr-button";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("receivables.detail.title") };
}

const KIND: Record<LedgerKind, { variant: "indigo" | "matcha" | "yamabuki" | "neutral" }> = {
  delivery: { variant: "indigo" },
  deposit: { variant: "yamabuki" },
  payment: { variant: "matcha" },
  refund: { variant: "neutral" },
};

type LedgerRow = {
  entry_at: string;
  kind: LedgerKind;
  ref_id: string;
  sales_order_id: string | null;
  so_number: string | null;
  line_no: number | null;
  description: string | null;
  qty: number | null;
  debit_vnd: number;
  credit_vnd: number;
};

export default function Page({ params }: { params: Promise<{ customerId: string }> }) {
  return (
    <Suspense fallback={<DetailPageSkeleton stats={3} cards={1} />}>
      <Detail params={params} />
    </Suspense>
  );
}

async function Detail({ params }: { params: Promise<{ customerId: string }> }) {
  const [{ customerId }, user, t] = await Promise.all([params, getSessionUser(), getT()]);
  const kindLabel = (k: LedgerKind) => (k === "delivery" ? t("receivables.ledger.delivery") : t(`enums.paymentKind.${k}`));
  if (!can(user, BALANCE_RULE)) return <AccessDenied />;
  if (!isUuid(customerId)) notFound();

  const supabase = await createClient();
  const [balRes, ledgerRes, bank] = await Promise.all([
    supabase
      .from("v_customer_balance")
      .select("customer_id, code, name, delivered_vnd, paid_vnd, balance_vnd, oldest_unpaid_delivery_at")
      .eq("customer_id", customerId)
      .maybeSingle(),
    supabase
      .from("v_customer_ledger")
      .select("entry_at, kind, ref_id, sales_order_id, so_number, line_no, description, qty, debit_vnd, credit_vnd")
      .eq("customer_id", customerId)
      .order("entry_at", { ascending: true })
      .limit(5000),
    getBankSettings(),
  ]);
  if (balRes.error) throw balRes.error;
  if (ledgerRes.error) throw ledgerRes.error;
  const c = balRes.data;
  if (!c) notFound();

  const delivered = Number(c.delivered_vnd ?? 0);
  const paid = Number(c.paid_vnd ?? 0);
  const balance = Number(c.balance_vnd ?? 0);
  const owing = balance > 0;
  const aging = agingOf(balance, c.oldest_unpaid_delivery_at, new Date());

  // Số dư luỹ kế tính theo thời gian, hiển thị mới nhất trước.
  const ledger = withRunningBalance(
    ((ledgerRes.data ?? []) as unknown as LedgerRow[]).map((r) => ({
      ...r,
      debit_vnd: Number(r.debit_vnd ?? 0),
      credit_vnd: Number(r.credit_vnd ?? 0),
    })),
  ).reverse();
  type Row = (typeof ledger)[number];

  const bankInfo = bank.configured && bank.accountNo && bank.accountName
    ? { shortName: bank.bank?.shortName ?? bank.bin ?? "", accountNo: bank.accountNo, accountName: bank.accountName }
    : null;
  const reminder = owing
    ? buildReminderText({
        customerName: c.name,
        balanceVnd: balance,
        bank: bankInfo,
        transferContent: bankInfo ? paymentTransferContent(bank.prefix, c.code) : null,
      })
    : null;

  const columns: DataColumn<Row>[] = [
    { key: "date", header: t("receivables.ledger.colDate"), cell: (r) => <span className="tabular-nums">{formatDate(r.entry_at)}</span> },
    {
      key: "desc",
      header: t("receivables.ledger.colDescription"),
      primary: true,
      cell: (r) => (
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <Badge variant={KIND[r.kind]?.variant ?? "neutral"}>{kindLabel(r.kind)}</Badge>
          {r.so_number && r.sales_order_id && can(user, "order.read") ? (
            <Link
              href={`/orders/${r.sales_order_id}`}
              className="font-medium text-primary tabular-nums hover:underline focus-visible:underline"
            >
              {r.so_number}
            </Link>
          ) : r.so_number ? (
            <span className="font-medium tabular-nums">{r.so_number}</span>
          ) : null}
          <span className="text-ink-muted">
            {r.description ?? ""}
            {r.kind === "delivery" && r.qty ? ` × ${r.qty}` : ""}
          </span>
        </span>
      ),
    },
    {
      key: "debit",
      header: t("receivables.ledger.colDebit"),
      align: "right",
      cell: (r) => (r.debit_vnd > 0 ? formatVND(r.debit_vnd) : <span className="text-ink-muted">—</span>),
    },
    {
      key: "credit",
      header: t("receivables.ledger.colCredit"),
      align: "right",
      cell: (r) => (r.credit_vnd > 0 ? <span className="text-matcha-ink">{formatVND(r.credit_vnd)}</span> : <span className="text-ink-muted">—</span>),
    },
    {
      key: "balance",
      header: t("receivables.ledger.colBalance"),
      align: "right",
      cell: (r) => <span className="font-medium">{formatVND(r.balanceVnd)}</span>,
    },
  ];

  return (
    <>
      <PageHeader
        title={c.name}
        titleJa="売掛金"
        description={
          <span className="flex flex-wrap items-center gap-2">
            <span className="tabular-nums">{c.code}</span>
            <span>· {t("receivables.detail.title")}</span>
            {aging ? <Badge variant={aging.variant}>{t("receivables.oldestDebt", { n: aging.days })}</Badge> : null}
          </span>
        }
        actions={
          <Link href="/receivables" className="inline-flex min-h-11 items-center gap-1.5 text-sm text-ink-muted hover:text-ink">
            <ArrowLeft aria-hidden="true" className="size-4" />
            {t("nav.receivables")}
          </Link>
        }
      />
      <div className="space-y-6">
        <section aria-label={t("receivables.detail.summary")} className="grid gap-3 sm:grid-cols-3">
          <StatCard label={t("receivables.list.colDelivered")} value={formatVND(delivered)} tone="ai" />
          <StatCard label={t("receivables.detail.paid")} value={formatVND(paid)} tone="matcha" />
          <StatCard
            label={balance < 0 ? t("receivables.list.filterPrepaid") : t("receivables.list.colOwed")}
            value={formatVND(Math.abs(balance))}
            tone={owing ? "shu" : balance < 0 ? "matcha" : "neutral"}
            hint={t("receivables.detail.balanceHint")}
          />
        </section>

        <div className="flex flex-wrap items-center gap-2">
          {can(user, "payment.write") ? (
            <Link
              href={`/payments/new?customer=${customerId}`}
              className={buttonVariants({ variant: owing ? "outline" : "primary" })}
            >
              <Plus aria-hidden="true" />
              {t("payments.action.record")}
            </Link>
          ) : null}
          {owing ? (
            <>
              <PaymentQrButton
                customerId={customerId}
                customerName={c.name}
                balanceVnd={balance}
                bankConfigured={bank.configured}
                canConfigure={can(user, "settings.write")}
              />
              {reminder ? <CopyButton text={reminder} label={t("receivables.detail.copyReminder")} /> : null}
            </>
          ) : null}
        </div>

        {owing && !bank.configured ? (
          <Alert variant="warning" title={t("receivables.noBankTitle")}>
            {can(user, "settings.write") ? (
              <>
                {t("receivables.detail.noBankBefore")}{" "}
                <Link href="/settings?tab=payment" className="font-medium underline underline-offset-2">
                  {t("nav.settings")}
                </Link>{" "}
                {t("receivables.detail.noBankAfter")}
              </>
            ) : (
              t("receivables.detail.noBankNoPermission")
            )}
          </Alert>
        ) : null}

        <section aria-labelledby="ledger-title" className="space-y-3">
          <h2 id="ledger-title" className="font-serif text-base font-semibold">
            {t("receivables.detail.ledgerTitle")}
          </h2>
          <DataList
            columns={columns}
            rows={ledger}
            rowKey={(r) => `${r.kind}:${r.ref_id}`}
            caption={t("receivables.detail.ledgerCaption")}
            empty={
              <Card>
                <EmptyState
                  icon={ScrollText}
                  title={t("receivables.detail.emptyTitle")}
                  description={t("receivables.detail.emptyDescription")}
                />
              </Card>
            }
          />
        </section>
      </div>
    </>
  );
}
