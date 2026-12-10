import Link from "next/link";
import { Banknote, Scale, Hourglass } from "lucide-react";
import { getT } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { formatDate, formatVND } from "@/lib/format";
import { buildHref } from "@/components/data/query-string";
import { parsePage } from "@/components/data/pagination-utils";
import { FilterChips } from "@/components/data/filter-chips";
import { Pagination } from "@/components/data/pagination";
import { DataList } from "@/components/data/data-list";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Select } from "@/components/ui/select";
import { StatCard } from "@/components/ui/stat-card";
import { Button } from "@/components/ui/button";
import { depositShortfall, type PaymentKind, type PaymentMethod } from "../payment-logic";
import { CancelPaymentButton } from "./cancel-payment-button";

const PAGE_SIZE = 20;
const KINDS = ["deposit", "payment", "refund"] as const;

type Props = {
  tab: "list" | "balance" | "deposit";
  customerId?: string;
  kind?: string;
  page?: string;
  canWrite: boolean;
};

export async function PaymentsContent(props: Props) {
  if (props.tab === "balance") return <BalanceTab {...props} />;
  if (props.tab === "deposit") return <DepositTab {...props} />;
  return <ListTab {...props} />;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function ErrorBox({ message }: { message: string }) {
  const t = await getT();
  return <Alert variant="error">{t("payments.error.load", { message })}</Alert>;
}

/* ---------------------------------- Danh sách ---------------------------------- */

async function ListTab({ customerId, kind, page, canWrite }: Props) {
  const t = await getT();
  const supabase = await createClient();
  const current = parsePage(page);
  const kindFilter = KINDS.find((k) => k === kind);
  const customerFilter = customerId && UUID.test(customerId) ? customerId : undefined;

  let q = supabase
    .from("payments")
    .select("id, customer_id, amount_vnd, kind, method, paid_at, reference, note, status", { count: "exact" })
    .order("paid_at", { ascending: false })
    .range((current - 1) * PAGE_SIZE, current * PAGE_SIZE - 1);
  if (kindFilter) q = q.eq("kind", kindFilter);
  if (customerFilter) q = q.eq("customer_id", customerFilter);

  const [paymentsRes, customersRes] = await Promise.all([
    q,
    supabase.from("v_customer_balance").select("customer_id, code, name").order("name"),
  ]);
  if (paymentsRes.error) return <ErrorBox message={paymentsRes.error.message} />;
  const customers = customersRes.data ?? [];
  const nameOf = new Map(customers.map((c) => [c.customer_id, c.name]));
  const rows = paymentsRes.data ?? [];
  const params = { tab: "list", customer: customerFilter, kind: kindFilter };
  const kindText = (k: string) => t(`enums.paymentKind.${k as PaymentKind}`);
  const methodText = (m: string) => t(`enums.paymentMethod.${m as PaymentMethod}`);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <FilterChips
          basePath="/payments"
          params={params}
          paramName="kind"
          active={kindFilter}
          label={t("payments.list.filterKind")}
          options={KINDS.map((k) => ({ value: k, label: t(`enums.paymentKind.${k}`) }))}
        />
        <form action="/payments" method="get" className="flex items-end gap-2">
          <input type="hidden" name="tab" value="list" />
          {kindFilter ? <input type="hidden" name="kind" value={kindFilter} /> : null}
          <div className="w-full min-w-0 sm:w-64">
            <label htmlFor="flt-customer" className="sr-only">
              {t("payments.list.filterCustomer")}
            </label>
            <Select id="flt-customer" name="customer" defaultValue={customerFilter ?? ""}>
              <option value="">{t("payments.list.allCustomers")}</option>
              {customers.map((c) => (
                <option key={c.customer_id} value={c.customer_id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </div>
          <Button type="submit" variant="outline">
            {t("payments.list.filter")}
          </Button>
        </form>
      </div>

      <DataList
        caption={t("payments.list.caption")}
        rows={rows}
        rowKey={(r) => r.id}
        empty={
          <Card>
            <EmptyState
              icon={Banknote}
              title={t("payments.list.emptyTitle")}
              description={t("payments.list.emptyDescription")}
              action={
                canWrite ? (
                  <Link href="/payments/new" className={buttonVariants()}>
                    {t("payments.action.record")}
                  </Link>
                ) : undefined
              }
            />
          </Card>
        }
        columns={[
          { key: "paid_at", header: t("payments.list.colDate"), cell: (r) => formatDate(r.paid_at), className: "whitespace-nowrap" },
          {
            key: "customer",
            header: t("term.customer"),
            primary: true,
            cell: (r) => nameOf.get(r.customer_id) ?? "—",
          },
          {
            key: "kind",
            header: t("payments.list.colKind"),
            cell: (r) => (
              <Badge variant={r.kind === "deposit" ? "yamabuki" : r.kind === "refund" ? "shu" : "indigo"}>
                {kindText(r.kind)}
              </Badge>
            ),
          },
          { key: "method", header: t("payments.form.method"), cell: (r) => methodText(r.method) },
          {
            key: "amount",
            header: t("payments.form.amount"),
            align: "right",
            cell: (r) => (
              <span className={r.status === "CANCELLED" ? "text-ink-muted line-through" : "font-medium"}>
                {r.kind === "refund" ? "-" : ""}
                {formatVND(r.amount_vnd)}
              </span>
            ),
          },
          { key: "ref", header: t("payments.list.colReference"), cell: (r) => r.reference ?? "—", hideOnMobile: true },
          {
            key: "status",
            header: t("payments.list.colStatus"),
            cell: (r) =>
              r.status === "CANCELLED" ? (
                <Badge variant="neutral">{t("enums.paymentStatus.CANCELLED")}</Badge>
              ) : (
                <Badge variant="matcha">{t("enums.paymentStatus.POSTED")}</Badge>
              ),
          },
          {
            key: "actions",
            header: "",
            align: "right",
            cell: (r) =>
              canWrite && r.status !== "CANCELLED" ? (
                <CancelPaymentButton
                  paymentId={r.id}
                  summary={`${kindText(r.kind)} ${formatDate(r.paid_at)} - ${nameOf.get(r.customer_id) ?? t("payments.list.customerFallback")}`}
                  amountVnd={r.amount_vnd}
                />
              ) : null,
          },
        ]}
      />

      <Pagination page={current} pageSize={PAGE_SIZE} total={paymentsRes.count ?? 0} basePath="/payments" params={params} />
    </div>
  );
}

/* ----------------------------------- Công nợ ----------------------------------- */

async function BalanceTab({ page, canWrite }: Props) {
  const t = await getT();
  const supabase = await createClient();
  const current = parsePage(page);
  const { data, error, count } = await supabase
    .from("v_customer_balance")
    .select("customer_id, code, name, ordered_vnd, delivered_vnd, paid_vnd, balance_vnd, order_count", {
      count: "exact",
    })
    .gt("order_count", 0)
    .order("balance_vnd", { ascending: false, nullsFirst: false })
    .order("name")
    .range((current - 1) * PAGE_SIZE, current * PAGE_SIZE - 1);
  if (error) return <ErrorBox message={error.message} />;

  const totals = await supabase.from("v_customer_balance").select("balance_vnd, paid_vnd, delivered_vnd");
  const sum = (k: "balance_vnd" | "paid_vnd" | "delivered_vnd", positiveOnly = false) =>
    (totals.data ?? []).reduce((s, r) => {
      const v = r[k] ?? 0;
      return s + (positiveOnly && v < 0 ? 0 : v);
    }, 0);
  const rows = data ?? [];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatCard label={t("payments.balance.totalOwed")} tone="shu" value={formatVND(sum("balance_vnd", true))} hint={t("payments.balance.totalOwedHint")} icon={<Scale />} />
        <StatCard label={t("payments.balance.delivered")} tone="ai" value={formatVND(sum("delivered_vnd"))} />
        <StatCard label={t("payments.balance.collected")} tone="matcha" value={formatVND(sum("paid_vnd"))} />
      </div>

      <DataList
        caption={t("payments.balance.caption")}
        rows={rows}
        rowKey={(r) => r.customer_id}
        empty={
          <Card>
            <EmptyState icon={Scale} title={t("payments.balance.emptyTitle")} description={t("payments.balance.emptyDescription")} />
          </Card>
        }
        columns={[
          {
            key: "name",
            header: t("term.customer"),
            primary: true,
            cell: (r) => (
              <>
                {r.name} <span className="text-xs font-normal text-ink-muted">{r.code}</span>
              </>
            ),
          },
          { key: "orders", header: t("payments.balance.colOrders"), align: "right", cell: (r) => r.order_count ?? 0 },
          { key: "ordered", header: t("payments.balance.colOrdered"), align: "right", cell: (r) => formatVND(r.ordered_vnd) },
          { key: "delivered", header: t("payments.balance.delivered"), align: "right", cell: (r) => formatVND(r.delivered_vnd) },
          { key: "paid", header: t("payments.balance.colPaid"), align: "right", cell: (r) => formatVND(r.paid_vnd) },
          {
            key: "balance",
            header: t("payments.balance.colOwed"),
            align: "right",
            cell: (r) => (
              <span className={(r.balance_vnd ?? 0) > 0 ? "font-semibold text-shu-ink" : "text-ink-muted"}>
                {formatVND(r.balance_vnd)}
              </span>
            ),
          },
          {
            key: "actions",
            header: "",
            align: "right",
            cell: (r) =>
              canWrite ? (
                <Link
                  href={`/payments/new?customer=${r.customer_id}`}
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                  aria-label={t("payments.balance.recordFor", { name: r.name })}
                >
                  {t("payments.balance.record")}
                </Link>
              ) : null,
          },
        ]}
      />
      <Pagination page={current} pageSize={PAGE_SIZE} total={count ?? 0} basePath="/payments" params={{ tab: "balance" }} />
    </div>
  );
}

/* ------------------------------------ Chờ cọc ----------------------------------- */

async function DepositTab({ canWrite }: Props) {
  const t = await getT();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("v_sales_order_summary")
    .select("id, so_number, customer_id, customer_name, order_date, quoted_total_vnd, deposit_required_vnd, deposit_received_vnd")
    .eq("status", "OPEN")
    .order("order_date", { ascending: true })
    .limit(500);
  if (error) return <ErrorBox message={error.message} />;

  const rows = (data ?? []).filter((o) => (o.deposit_required_vnd ?? 0) > (o.deposit_received_vnd ?? 0));
  const total = rows.reduce(
    (s, o) =>
      s +
      depositShortfall({
        depositRequiredVnd: o.deposit_required_vnd ?? 0,
        depositReceivedVnd: o.deposit_received_vnd ?? 0,
      }),
    0,
  );

  return (
    <div className="space-y-4">
      <StatCard
        label={t("payments.deposit.shortfall")}
        tone="yamabuki"
        value={formatVND(total)}
        hint={t("payments.deposit.count", { n: rows.length })}
        icon={<Hourglass />}
        className="sm:max-w-sm"
      />
      <DataList
        caption={t("payments.deposit.caption")}
        rows={rows}
        rowKey={(r) => r.id}
        empty={
          <Card>
            <EmptyState icon={Hourglass} title={t("payments.deposit.emptyTitle")} description={t("payments.deposit.emptyDescription")} />
          </Card>
        }
        columns={[
          {
            key: "so",
            header: t("payments.deposit.colOrder"),
            primary: true,
            cell: (r) => (
              <Link href={`/orders/${r.id}`} className="underline-offset-2 hover:underline">
                {r.so_number}
              </Link>
            ),
          },
          { key: "customer", header: t("term.customer"), cell: (r) => r.customer_name },
          { key: "date", header: t("payments.deposit.colOrderDate"), cell: (r) => formatDate(r.order_date) },
          { key: "quoted", header: t("payments.form.quoted"), align: "right", cell: (r) => formatVND(r.quoted_total_vnd) },
          { key: "req", header: t("payments.form.depositRequired"), align: "right", cell: (r) => formatVND(r.deposit_required_vnd) },
          { key: "recv", header: t("payments.form.received"), align: "right", cell: (r) => formatVND(r.deposit_received_vnd) },
          {
            key: "short",
            header: t("payments.deposit.colShort"),
            align: "right",
            cell: (r) => (
              <span className="font-semibold text-yamabuki-ink">
                {formatVND((r.deposit_required_vnd ?? 0) - (r.deposit_received_vnd ?? 0))}
              </span>
            ),
          },
          {
            key: "actions",
            header: "",
            align: "right",
            cell: (r) =>
              canWrite ? (
                <Link
                  href={buildHref("/payments/new", { customer: r.customer_id, order: r.id })}
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                  aria-label={t("payments.deposit.recordFor", { so: r.so_number })}
                >
                  {t("payments.deposit.record")}
                </Link>
              ) : null,
          },
        ]}
      />
    </div>
  );
}
