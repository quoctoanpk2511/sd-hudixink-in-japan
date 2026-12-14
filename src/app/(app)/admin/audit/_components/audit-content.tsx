import Link from "next/link";
import { History } from "lucide-react";
import { DataList } from "@/components/data/data-list";
import { FilterChips } from "@/components/data/filter-chips";
import { Pagination } from "@/components/data/pagination";
import { parsePage } from "@/components/data/pagination-utils";
import { AccessDenied } from "@/components/layout/access-denied";
import { getSessionUser } from "@/components/layout/session";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import type { Messages } from "@/i18n/messages";
import { getT } from "@/i18n/server";
import type { Translator } from "@/i18n/translate";
import { can } from "@/lib/auth";
import { formatDate, formatJPY, formatVND } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { formatDateTimeVN } from "../../../settings/settings-meta";
import { permissionLabel, roleLabel } from "../../labels";
import { enumLabel, fieldLabel } from "../audit-labels";
import {
  AUDIT_TABLES,
  auditChanges,
  isAuditTable,
  valueKind,
  type AuditAction,
  type AuditRecord,
  type AuditTable,
} from "../audit-logic";

const PAGE_SIZE = 30;
const ACTION_VARIANT = { INSERT: "matcha", UPDATE: "indigo", DELETE: "shu" } as const;

type Row = {
  id: number;
  table_name: AuditTable;
  record_id: string | null;
  action: AuditAction;
  old_data: AuditRecord | null;
  new_data: AuditRecord | null;
  changed_by: string | null;
  changed_at: string;
};

export async function AuditContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [user, sp, t] = await Promise.all([getSessionUser(), searchParams, getT()]);
  if (!can(user, "user.manage")) return <AccessDenied />;

  const first = (k: string) => {
    const v = sp[k];
    return Array.isArray(v) ? v[0] : v;
  };
  const rawTable = first("table");
  const table = isAuditTable(rawTable) ? rawTable : undefined;
  const page = parsePage(first("page"));

  const supabase = await createClient();
  const people = (await supabase.from("profiles").select("id, full_name").order("full_name")).data ?? [];
  const person = people.find((p) => p.id === first("by"))?.id;

  const from = (page - 1) * PAGE_SIZE;
  let q = supabase
    .from("audit_logs")
    .select("id, table_name, record_id, action, old_data, new_data, changed_by, changed_at", { count: "exact" })
    .in("table_name", table ? [table] : [...AUDIT_TABLES])
    .order("changed_at", { ascending: false })
    .order("id", { ascending: false })
    .range(from, from + PAGE_SIZE - 1);
  if (person) q = q.eq("changed_by", person);

  const res = await q;
  if (res.error) return <Alert variant="error">{t("admin.audit.loadError")}</Alert>;
  const rows = (res.data ?? []) as unknown as Row[];
  const ctx = await loadContext(rows, new Map(people.map((p) => [p.id, p.full_name])), t);
  const params = { table, by: person };

  return (
    <div className="space-y-4">
      <FilterChips
        basePath="/admin/audit"
        params={params}
        paramName="table"
        active={table}
        label={t("admin.audit.filterTable")}
        options={AUDIT_TABLES.map((v) => ({ value: v, label: t(`admin.audit.table.${v}`) }))}
      />
      <FilterChips
        basePath="/admin/audit"
        params={params}
        paramName="by"
        active={person}
        label={t("admin.audit.who")}
        allLabel={t("admin.audit.everyone")}
        options={people.map((p) => ({ value: p.id, label: p.full_name }))}
      />
      <DataList
        caption={t("admin.audit.caption")}
        rows={rows}
        rowKey={(r) => String(r.id)}
        empty={<EmptyState icon={History} title={t("admin.audit.empty")} />}
        columns={[
          {
            key: "what",
            header: t("admin.audit.what"),
            primary: true,
            cell: (r) => <What row={r} ctx={ctx} t={t} />,
          },
          { key: "changes", header: t("admin.audit.changes"), cell: (r) => <Changes row={r} ctx={ctx} t={t} /> },
          {
            key: "who",
            header: t("admin.audit.who"),
            cell: (r) => (r.changed_by ? ctx.names.get(r.changed_by) : null) ?? t("admin.audit.system"),
          },
          {
            key: "at",
            header: t("admin.audit.at"),
            className: "whitespace-nowrap tabular-nums",
            cell: (r) => formatDateTimeVN(r.changed_at),
          },
        ]}
      />
      <Pagination page={page} pageSize={PAGE_SIZE} total={res.count ?? 0} basePath="/admin/audit" params={params} />
    </div>
  );
}

type Ctx = {
  /** uuid -> tên (người dùng, vai trò, khách, người bán, đơn vị vận chuyển) */
  names: ReadonlyMap<string, string>;
  items: ReadonlyMap<string, { orderId: string; label: string }>;
};

/** Tra tên cho các mã xuất hiện trong trang đang xem. */
async function loadContext(rows: Row[], people: ReadonlyMap<string, string>, t: Translator<Messages>): Promise<Ctx> {
  const ids = (field: string) => [
    ...new Set(
      rows.flatMap((r) => [r.old_data?.[field], r.new_data?.[field]]).filter((v): v is string => typeof v === "string"),
    ),
  ];
  const itemIds = rows.flatMap((r) => (r.table_name === "order_item_costs" && r.record_id ? [r.record_id] : []));
  const supabase = await createClient();
  const [customers, vendors, carriers, roles, items] = await Promise.all([
    supabase.from("customers").select("id, name").in("id", ids("customer_id")),
    supabase.from("vendors").select("id, name").in("id", ids("vendor_id")),
    supabase.from("carriers").select("id, name").in("id", ids("carrier_id")),
    supabase.from("roles").select("id, code, name"),
    supabase.from("order_items").select("id, sales_order_id, requested_text, sales_orders(so_number)").in("id", itemIds),
  ]);
  const names = new Map(people);
  for (const r of [customers, vendors, carriers]) for (const x of r.data ?? []) names.set(x.id, x.name);
  for (const r of roles.data ?? []) names.set(r.id, roleLabel(r, t));
  type Item = { id: string; sales_order_id: string; requested_text: string; sales_orders: { so_number: string } | null };
  return {
    names,
    items: new Map(
      ((items.data ?? []) as unknown as Item[]).map((i) => [
        i.id,
        { orderId: i.sales_order_id, label: [i.sales_orders?.so_number, i.requested_text].filter(Boolean).join(" · ") },
      ]),
    ),
  };
}

function reference(r: Row, ctx: Ctx): { label: string; href?: string } {
  const data = r.new_data ?? r.old_data ?? {};
  const str = (k: string) => (typeof data[k] === "string" ? (data[k] as string) : "");
  const link = (label: string, href: string) => (r.action === "DELETE" ? { label } : { label, href });
  const name = (k: string) => ({ label: ctx.names.get(str(k)) ?? "—" });
  switch (r.table_name) {
    case "quotations":
      return link(str("qt_number"), `/quotes/${r.record_id}`);
    case "sales_orders":
      return link(str("so_number"), `/orders/${r.record_id}`);
    case "purchases":
      return link(str("po_number"), `/purchases/${r.record_id}`);
    case "batches":
      return link(str("code"), `/batches/${r.record_id}`);
    case "payments":
      return link(name("customer_id").label, `/receivables/${str("customer_id")}`);
    case "order_item_costs": {
      const item = ctx.items.get(r.record_id ?? "");
      return item ? { label: item.label, href: `/orders/${item.orderId}` } : { label: "—" };
    }
    case "user_roles":
      return name("user_id");
    case "role_permissions":
      return name("role_id");
    case "profiles":
      return { label: str("full_name") || "—" };
    // Dữ liệu gốc chỉ có bản chụp khi xoá hẳn: hiện tên, không có liên kết.
    case "products":
      return { label: str("name_vi") || "—" };
    case "product_variants":
      return { label: str("label") || "—" };
    case "product_aliases":
      return { label: str("alias") || "—" };
    case "customer_addresses":
      return { label: [str("label"), str("address")].filter(Boolean).join(" · ") || "—" };
    case "customers":
    case "vendors":
    case "carriers":
      return { label: [str("code"), str("name")].filter(Boolean).join(" · ") || "—" };
  }
}

type CellProps = { row: Row; ctx: Ctx; t: Translator<Messages> };

function What({ row, ctx, t }: CellProps) {
  const ref = reference(row, ctx);
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={ACTION_VARIANT[row.action]}>{t(`admin.audit.action.${row.action}`)}</Badge>
        <span>{t(`admin.audit.table.${row.table_name}`)}</span>
      </div>
      {ref.href ? (
        <Link href={ref.href} className="inline-flex min-h-11 items-center text-primary hover:underline lg:min-h-0">
          {ref.label}
        </Link>
      ) : (
        <span className="text-ink-muted">{ref.label}</span>
      )}
    </div>
  );
}

function Changes({ row, ctx, t }: CellProps) {
  const changes = auditChanges(row.table_name, row.action, row.old_data, row.new_data);
  if (changes.length === 0) return <span className="text-ink-muted">—</span>;
  const show = (field: string, value: unknown, record: AuditRecord | null) =>
    formatValue(row.table_name, field, value, record, ctx, t);
  return (
    <ul className="min-w-0 space-y-0.5 max-lg:text-right lg:max-w-md lg:whitespace-normal">
      {changes.map((c) => (
        <li key={c.field} className="break-words">
          <span className="text-ink-muted">{fieldLabel(c.field, t)}: </span>
          {row.action === "UPDATE" ? (
            <>
              <span>{show(c.field, c.from, row.old_data)}</span>
              <span aria-hidden="true" className="mx-1.5 text-shu">
                →
              </span>
              <span className="sr-only">{t("settings.history.changedTo")}</span>
            </>
          ) : null}
          <span className="font-medium">{show(c.field, row.action === "DELETE" ? c.from : c.to, row.action === "DELETE" ? row.old_data : row.new_data)}</span>
        </li>
      ))}
    </ul>
  );
}

function formatValue(
  table: AuditTable,
  field: string,
  value: unknown,
  record: AuditRecord | null,
  ctx: Ctx,
  t: Translator<Messages>,
): string {
  if (value === null || value === undefined || value === "") return "—";
  if (field === "permission_code") return permissionLabel(String(value), String(value), t);
  const label = enumLabel(table, field, String(value), t);
  if (label) return label;
  switch (valueKind(field, value, record)) {
    case "vnd":
      return formatVND(Number(value));
    case "jpy":
      return formatJPY(Number(value));
    case "percent":
      return `${String(value).replace(".", ",")}%`;
    case "date":
      return formatDate(String(value));
    case "datetime":
      return formatDateTimeVN(String(value));
    case "boolean":
      return value ? t("admin.audit.yes") : t("admin.audit.no");
    case "id":
      return ctx.names.get(String(value)) ?? `…${String(value).slice(-6)}`;
    default:
      return typeof value === "object" ? JSON.stringify(value) : String(value);
  }
}
