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
import { getT } from "@/i18n/server";
import { can } from "@/lib/auth";
import { BALANCE_RULE } from "@/lib/permissions";
import { formatDate, formatVND } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { DeleteRecordDialog } from "../../products/_components/delete-record-dialog";
import { DetailSkeleton } from "../../products/_components/skeletons";
import { isUuid } from "../../products/_lib/form-data";
import { getNavItem } from "../../products/_lib/nav-item";
import { deleteAddressAction, deleteCustomerAction, saveAddressAction, saveCustomerAction } from "../actions";
import { AddressSection } from "../_components/address-section";
import { CustomerForm } from "../_components/customer-form";
import { isCustomerGroup, ORDER_STATUS_TONE } from "../_lib/labels";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("masterData.customer.detail.title") };
}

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
  const [{ id }, user, t] = await Promise.all([params, getSessionUser(), getT()]);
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
      header: t("masterData.customer.detail.colOrderNo"),
      primary: true,
      cell: (r) => (
        <Link href={`/orders/${r.id}`} className="font-medium text-primary tabular-nums hover:underline focus-visible:underline">
          {r.so_number}
        </Link>
      ),
    },
    { key: "date", header: t("masterData.customer.detail.colOrderDate"), cell: (r) => formatDate(r.order_date) },
    {
      key: "status",
      header: t("masterData.shared.colStatus"),
      cell: (r) => (
        <StatusBadge
          tone={ORDER_STATUS_TONE[r.status] ?? "neutral"}
          label={r.status in ORDER_STATUS_TONE ? t(`enums.orderStatus.${r.status as "OPEN" | "COMPLETED" | "CANCELLED"}`) : r.status}
        />
      ),
    },
    { key: "lines", header: t("masterData.customer.detail.colItems"), align: "right", cell: (r) => r.line_count ?? 0 },
    { key: "total", header: t("masterData.customer.detail.colQuoted"), align: "right", cell: (r) => formatVND(r.quoted_total_vnd) },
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
            <span>· {isCustomerGroup(c.group_code) ? t(`enums.customerGroup.${c.group_code}`) : c.group_code}</span>
            <Badge variant={c.is_active ? "matcha" : "neutral"}>
              {c.is_active ? t("masterData.customer.active") : t("masterData.customer.inactive")}
            </Badge>
          </span>
        }
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <Link href="/customers" className="inline-flex min-h-11 items-center gap-1.5 text-sm text-ink-muted hover:text-ink">
              <ArrowLeft aria-hidden="true" className="size-4" />
              {t("masterData.shared.backToList")}
            </Link>
            {can(user, "customer.delete") ? (
              <DeleteRecordDialog
                id={c.id}
                action={deleteCustomerAction}
                title={t("masterData.customer.delete.title", { name: c.name })}
                warning={t("masterData.customer.delete.warning", { name: c.name })}
              />
            ) : null}
          </div>
        }
      />
      <div className="space-y-6">
        {canBalance ? (
          <section aria-label={t("nav.receivables")} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label={t("masterData.customer.detail.priced")} value={formatVND(Number(balance?.ordered_vnd ?? 0))} tone="ai" />
            <StatCard label={t("masterData.customer.detail.delivered")} value={formatVND(Number(balance?.delivered_vnd ?? 0))} />
            <StatCard label={t("masterData.customer.detail.paid")} value={formatVND(Number(balance?.paid_vnd ?? 0))} tone="matcha" />
            <StatCard
              label={t("nav.receivables")}
              value={formatVND(owed)}
              tone={owed > 0 ? "shu" : "neutral"}
              hint={t("masterData.customer.detail.balanceHint")}
            />
          </section>
        ) : null}
        {canBalance ? (
          <p>
            <Link
              href={`/receivables/${c.id}`}
              className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-primary hover:underline focus-visible:underline"
            >
              {t("masterData.customer.detail.viewLedger")}
              <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          </p>
        ) : null}

        <Card>
          <CardHeader>
            <CardTitle>{t("masterData.customer.detail.infoTitle")}</CardTitle>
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
                <Item label={t("masterData.customer.form.phone")} value={c.phone} />
                <Item label="Zalo" value={c.zalo} />
                <Item label="Facebook" value={c.facebook} />
                <Item label={t("masterData.shared.ownMarkup")} value={c.markup_pct != null ? `${c.markup_pct}%` : null} />
                <Item label={t("common.note")} value={c.note} />
              </dl>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("masterData.customer.detail.addressTitle")}</CardTitle>
            <CardDescription>{t("masterData.customer.detail.addressDescription")}</CardDescription>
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
              {t("masterData.customer.detail.recentOrders")}
            </h2>
            <DataList
              columns={orderColumns}
              rows={orders}
              rowKey={(r) => r.id}
              caption={t("masterData.customer.detail.ordersCaption")}
              empty={<p className="rounded-lg border border-line bg-card p-5 text-sm text-ink-muted">{t("masterData.customer.detail.noOrders")}</p>}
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
