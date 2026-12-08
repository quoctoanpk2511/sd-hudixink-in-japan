import Link from "next/link";
import { Banknote, Scale, Hourglass } from "lucide-react";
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
import { KIND_LABEL, depositShortfall, kindLabel, methodLabel } from "../payment-logic";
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

function ErrorBox({ message }: { message: string }) {
  return <Alert variant="error">Không tải được dữ liệu: {message}</Alert>;
}

/* ---------------------------------- Danh sách ---------------------------------- */

async function ListTab({ customerId, kind, page, canWrite }: Props) {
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

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <FilterChips
          basePath="/payments"
          params={params}
          paramName="kind"
          active={kindFilter}
          label="Lọc theo loại"
          options={KINDS.map((k) => ({ value: k, label: KIND_LABEL[k] }))}
        />
        <form action="/payments" method="get" className="flex items-end gap-2">
          <input type="hidden" name="tab" value="list" />
          {kindFilter ? <input type="hidden" name="kind" value={kindFilter} /> : null}
          <div className="w-full min-w-0 sm:w-64">
            <label htmlFor="flt-customer" className="sr-only">
              Lọc theo khách hàng
            </label>
            <Select id="flt-customer" name="customer" defaultValue={customerFilter ?? ""}>
              <option value="">Tất cả khách hàng</option>
              {customers.map((c) => (
                <option key={c.customer_id} value={c.customer_id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </div>
          <Button type="submit" variant="outline">
            Lọc
          </Button>
        </form>
      </div>

      <DataList
        caption="Danh sách thanh toán"
        rows={rows}
        rowKey={(r) => r.id}
        empty={
          <Card>
            <EmptyState
              icon={Banknote}
              title="Chưa có khoản thanh toán nào"
              description="Các khoản cọc, thanh toán và hoàn tiền sẽ hiện ở đây."
              action={
                canWrite ? (
                  <Link href="/payments/new" className={buttonVariants()}>
                    Ghi nhận thanh toán
                  </Link>
                ) : undefined
              }
            />
          </Card>
        }
        columns={[
          { key: "paid_at", header: "Ngày", cell: (r) => formatDate(r.paid_at), className: "whitespace-nowrap" },
          {
            key: "customer",
            header: "Khách",
            primary: true,
            cell: (r) => nameOf.get(r.customer_id) ?? "—",
          },
          {
            key: "kind",
            header: "Loại",
            cell: (r) => (
              <Badge variant={r.kind === "deposit" ? "yamabuki" : r.kind === "refund" ? "shu" : "indigo"}>
                {kindLabel(r.kind)}
              </Badge>
            ),
          },
          { key: "method", header: "Phương thức", cell: (r) => methodLabel(r.method) },
          {
            key: "amount",
            header: "Số tiền",
            align: "right",
            cell: (r) => (
              <span className={r.status === "CANCELLED" ? "text-ink-muted line-through" : "font-medium"}>
                {r.kind === "refund" ? "-" : ""}
                {formatVND(r.amount_vnd)}
              </span>
            ),
          },
          { key: "ref", header: "Tham chiếu", cell: (r) => r.reference ?? "—", hideOnMobile: true },
          {
            key: "status",
            header: "Trạng thái",
            cell: (r) =>
              r.status === "CANCELLED" ? <Badge variant="neutral">Đã huỷ</Badge> : <Badge variant="matcha">Đã ghi nhận</Badge>,
          },
          {
            key: "actions",
            header: "",
            align: "right",
            cell: (r) =>
              canWrite && r.status !== "CANCELLED" ? (
                <CancelPaymentButton
                  paymentId={r.id}
                  summary={`${kindLabel(r.kind)} ${formatDate(r.paid_at)} - ${nameOf.get(r.customer_id) ?? "khách"}`}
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
        <StatCard label="Tổng còn nợ" tone="shu" value={formatVND(sum("balance_vnd", true))} hint="Khách còn thiếu sau khi giao" icon={<Scale />} />
        <StatCard label="Đã giao" tone="ai" value={formatVND(sum("delivered_vnd"))} />
        <StatCard label="Đã thu" tone="matcha" value={formatVND(sum("paid_vnd"))} />
      </div>

      <DataList
        caption="Công nợ theo khách"
        rows={rows}
        rowKey={(r) => r.customer_id}
        empty={
          <Card>
            <EmptyState icon={Scale} title="Chưa có công nợ" description="Công nợ xuất hiện khi khách có đơn hàng." />
          </Card>
        }
        columns={[
          {
            key: "name",
            header: "Khách",
            primary: true,
            cell: (r) => (
              <>
                {r.name} <span className="text-xs font-normal text-ink-muted">{r.code}</span>
              </>
            ),
          },
          { key: "orders", header: "Số đơn", align: "right", cell: (r) => r.order_count ?? 0 },
          { key: "ordered", header: "Đã đặt", align: "right", cell: (r) => formatVND(r.ordered_vnd) },
          { key: "delivered", header: "Đã giao", align: "right", cell: (r) => formatVND(r.delivered_vnd) },
          { key: "paid", header: "Đã trả", align: "right", cell: (r) => formatVND(r.paid_vnd) },
          {
            key: "balance",
            header: "Còn nợ",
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
                  aria-label={`Ghi nhận thanh toán cho ${r.name}`}
                >
                  Ghi nhận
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
        label="Cọc còn thiếu"
        tone="yamabuki"
        value={formatVND(total)}
        hint={`${rows.length} đơn đang chờ cọc`}
        icon={<Hourglass />}
        className="sm:max-w-sm"
      />
      <DataList
        caption="Đơn đang chờ cọc"
        rows={rows}
        rowKey={(r) => r.id}
        empty={
          <Card>
            <EmptyState icon={Hourglass} title="Không có đơn nào chờ cọc" description="Tất cả đơn đang mở đã đủ cọc yêu cầu." />
          </Card>
        }
        columns={[
          {
            key: "so",
            header: "Đơn",
            primary: true,
            cell: (r) => (
              <Link href={`/orders/${r.id}`} className="underline-offset-2 hover:underline">
                {r.so_number}
              </Link>
            ),
          },
          { key: "customer", header: "Khách", cell: (r) => r.customer_name },
          { key: "date", header: "Ngày đặt", cell: (r) => formatDate(r.order_date) },
          { key: "quoted", header: "Đã báo giá", align: "right", cell: (r) => formatVND(r.quoted_total_vnd) },
          { key: "req", header: "Cọc yêu cầu", align: "right", cell: (r) => formatVND(r.deposit_required_vnd) },
          { key: "recv", header: "Đã nhận", align: "right", cell: (r) => formatVND(r.deposit_received_vnd) },
          {
            key: "short",
            header: "Còn thiếu",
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
                  aria-label={`Ghi nhận cọc cho đơn ${r.so_number}`}
                >
                  Ghi nhận cọc
                </Link>
              ) : null,
          },
        ]}
      />
    </div>
  );
}
