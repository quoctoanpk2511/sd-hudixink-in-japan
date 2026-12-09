import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { AccessDenied } from "@/components/layout/access-denied";
import { PageHeader } from "@/components/layout/page-header";
import { getSessionUser } from "@/components/layout/session";
import { DataList, type DataColumn } from "@/components/data/data-list";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { StatCard } from "@/components/ui/stat-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { can } from "@/lib/auth";
import { BALANCE_RULE } from "@/lib/permissions";
import { formatDate, formatVND } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { DetailSkeleton } from "../../products/_components/skeletons";
import { isUuid } from "../../products/_lib/form-data";
import { getNavItem } from "../../products/_lib/nav-item";
import { deleteAddressAction, saveAddressAction, saveCustomerAction } from "../actions";
import { AddressSection } from "../_components/address-section";
import { CustomerForm } from "../_components/customer-form";
import { GROUP_LABEL, ORDER_STATUS_LABEL, ORDER_STATUS_TONE } from "../_lib/labels";

export const metadata: Metadata = { title: "Chi tiết khách hàng" };

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<DetailSkeleton cards={3} />}>
      <CustomerDetail params={params} />
    </Suspense>
  );
}

type OrderRow = {
  id: string;
  so_number: string;
  order_date: string;
  status: string;
  quoted_total_vnd: number | null;
  line_count: number | null;
};

async function CustomerDetail({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, user] = await Promise.all([params, getSessionUser()]);
  if (!can(user, "customer.read")) return <AccessDenied />;
  if (!isUuid(id)) notFound();

  const canWrite = can(user, "customer.write");
  const canBalance = can(user, BALANCE_RULE);
  const canOrders = can(user, "order.read");
  const supabase = await createClient();

  const [customerRes, addressesRes, balanceRes, ordersRes] = await Promise.all([
    supabase
      .from("customers")
      .select("id, code, name, phone, zalo, facebook, group_code, markup_pct, note, is_active")
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("customer_addresses")
      .select("id, label, recipient, phone, address, is_default")
      .eq("customer_id", id)
      .order("is_default", { ascending: false })
      .order("created_at"),
    canBalance
      ? supabase
          .from("v_customer_balance")
          .select("ordered_vnd, delivered_vnd, paid_vnd, balance_vnd, order_count")
          .eq("customer_id", id)
          .maybeSingle()
      : Promise.resolve(null),
    canOrders
      ? supabase
          .from("v_sales_order_summary")
          .select("id, so_number, order_date, status, quoted_total_vnd, line_count")
          .eq("customer_id", id)
          .order("order_date", { ascending: false })
          .limit(20)
      : Promise.resolve(null),
  ]);
  const c = customerRes.data;
  if (!c) notFound();
  const balance = balanceRes?.data ?? null;
  const orders = (ordersRes?.data ?? []) as OrderRow[];
  const nav = getNavItem("/customers");

  const orderColumns: DataColumn<OrderRow>[] = [
    {
      key: "so",
      header: "Số đơn",
      primary: true,
      cell: (r) => (
        <Link href={`/orders/${r.id}`} className="font-medium text-primary tabular-nums hover:underline focus-visible:underline">
          {r.so_number}
        </Link>
      ),
    },
    { key: "date", header: "Ngày đặt", cell: (r) => formatDate(r.order_date) },
    {
      key: "status",
      header: "Trạng thái",
      cell: (r) => <StatusBadge tone={ORDER_STATUS_TONE[r.status] ?? "neutral"} label={ORDER_STATUS_LABEL[r.status] ?? r.status} />,
    },
    { key: "lines", header: "Số dòng", align: "right", cell: (r) => r.line_count ?? 0 },
    { key: "total", header: "Giá đã báo", align: "right", cell: (r) => formatVND(r.quoted_total_vnd) },
  ];

  const owed = Number(balance?.balance_vnd ?? 0);

  return (
    <>
      <PageHeader
        title={c.name}
        titleJa={nav.labelJa}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <span className="tabular-nums">{c.code}</span>
            <span>· {GROUP_LABEL[c.group_code] ?? c.group_code}</span>
            <Badge variant={c.is_active ? "matcha" : "neutral"}>{c.is_active ? "Hoạt động" : "Ngừng"}</Badge>
          </span>
        }
        actions={
          <Link href="/customers" className="inline-flex min-h-11 items-center gap-1.5 text-sm text-ink-muted hover:text-ink">
            <ArrowLeft aria-hidden="true" className="size-4" />
            Danh sách
          </Link>
        }
      />
      <div className="space-y-6">
        {canBalance ? (
          <section aria-label="Công nợ" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Đã chốt giá" value={formatVND(Number(balance?.ordered_vnd ?? 0))} tone="ai" />
            <StatCard label="Đã giao" value={formatVND(Number(balance?.delivered_vnd ?? 0))} />
            <StatCard label="Đã thanh toán" value={formatVND(Number(balance?.paid_vnd ?? 0))} tone="matcha" />
            <StatCard
              label="Công nợ"
              value={formatVND(owed)}
              tone={owed > 0 ? "shu" : "neutral"}
              hint="Đã giao trừ đã thanh toán"
            />
          </section>
        ) : null}
        {canBalance ? (
          <p>
            <Link
              href={`/receivables/${c.id}`}
              className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-primary hover:underline focus-visible:underline"
            >
              Xem sổ công nợ
              <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          </p>
        ) : null}

        <Card>
          <CardHeader>
            <CardTitle>Thông tin khách hàng</CardTitle>
          </CardHeader>
          <CardContent>
            {canWrite ? (
              <CustomerForm
                action={saveCustomerAction}
                customer={{
                  id: c.id,
                  name: c.name,
                  phone: c.phone,
                  zalo: c.zalo,
                  facebook: c.facebook,
                  groupCode: c.group_code,
                  markupPct: c.markup_pct,
                  note: c.note,
                  isActive: c.is_active,
                }}
              />
            ) : (
              <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
                <Item label="Số điện thoại" value={c.phone} />
                <Item label="Zalo" value={c.zalo} />
                <Item label="Facebook" value={c.facebook} />
                <Item label="% lãi riêng" value={c.markup_pct != null ? `${c.markup_pct}%` : null} />
                <Item label="Ghi chú" value={c.note} />
              </dl>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Địa chỉ giao hàng</CardTitle>
            <CardDescription>Một khách có thể có nhiều địa chỉ; địa chỉ mặc định được chọn sẵn khi tạo đơn.</CardDescription>
          </CardHeader>
          <CardContent>
            <AddressSection
              customerId={c.id}
              canWrite={canWrite}
              saveAction={saveAddressAction}
              deleteAction={deleteAddressAction}
              addresses={(addressesRes.data ?? []).map((a) => ({
                id: a.id,
                label: a.label,
                recipient: a.recipient,
                phone: a.phone,
                address: a.address,
                isDefault: a.is_default,
              }))}
            />
          </CardContent>
        </Card>

        {canOrders ? (
          <section aria-labelledby="orders-title" className="space-y-3">
            <h2 id="orders-title" className="font-serif text-base font-semibold">
              Đơn hàng gần đây
            </h2>
            <DataList
              columns={orderColumns}
              rows={orders}
              rowKey={(r) => r.id}
              caption="Đơn hàng của khách"
              empty={<p className="rounded-lg border border-line bg-card p-5 text-sm text-ink-muted">Khách chưa có đơn hàng nào.</p>}
            />
          </section>
        ) : null}
      </div>
    </>
  );
}

function Item({ label, value }: { label: string; value: string | null }) {
  return (
    <div>
      <dt className="text-xs text-ink-muted">{label}</dt>
      <dd className="font-medium break-words">{value ?? "—"}</dd>
    </div>
  );
}
