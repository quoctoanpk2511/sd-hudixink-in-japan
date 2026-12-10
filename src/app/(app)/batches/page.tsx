import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Package, Plus } from "lucide-react";
import { AccessDenied } from "@/components/layout/access-denied";
import { PageHeader } from "@/components/layout/page-header";
import { getSessionUser } from "@/components/layout/session";
import { DataList, type DataColumn } from "@/components/data/data-list";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/ui/status-badge";
import { getT } from "@/i18n/server";
import { can } from "@/lib/auth";
import { formatDate, formatVND } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { DialogButton } from "./_components/dialog-button";
import { CreateBatchForm } from "./_components/create-batch-form";
import { batchStatusTone, formatKg, isBatchStatus } from "./_lib/meta";
import { getActiveCarriers } from "./_lib/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("nav.batches") };
}

type Row = {
  id: string;
  code: string;
  name: string | null;
  status: string;
  carrier: string | null;
  transportMode: string;
  shipDate: string | null;
  lineCount: number;
  weightKg: number | null;
  shippingVnd: number | null;
  shippingIsEstimate: boolean;
};

async function BatchList() {
  const [user, t] = await Promise.all([getSessionUser(), getT()]);
  if (!can(user, "batch.write")) return <AccessDenied />;

  const supabase = await createClient();
  const [batchesRes, summaryRes, carriers] = await Promise.all([
    supabase
      .from("batches")
      .select(
        "id, code, name, status, transport_mode, courier_name, ship_date, created_at, chargeable_weight_kg, shipping_actual_vnd, shipping_calculated_vnd, carriers(name)",
      )
      .order("created_at", { ascending: false })
      .limit(200),
    supabase.from("v_batch_summary").select("batch_id, line_count"),
    getActiveCarriers(),
  ]);
  if (batchesRes.error) throw batchesRes.error;
  if (summaryRes.error) throw summaryRes.error;

  const lineCounts = new Map((summaryRes.data ?? []).map((s) => [s.batch_id, s.line_count ?? 0]));
  const rows: Row[] = (batchesRes.data ?? []).map((b) => ({
    id: b.id,
    code: b.code,
    name: b.name,
    status: b.status,
    carrier: b.transport_mode === "HAND_CARRY" ? b.courier_name : (b.carriers?.name ?? null),
    transportMode: b.transport_mode,
    shipDate: b.ship_date,
    lineCount: lineCounts.get(b.id) ?? 0,
    weightKg: b.chargeable_weight_kg,
    shippingVnd: b.shipping_actual_vnd ?? b.shipping_calculated_vnd,
    shippingIsEstimate: b.shipping_actual_vnd == null && b.shipping_calculated_vnd != null,
  }));

  const columns: DataColumn<Row>[] = [
    {
      key: "code",
      header: t("batches.list.colCode"),
      primary: true,
      cell: (r) => (
        <Link
          href={`/batches/${r.id}`}
          className="inline-flex min-h-11 items-center font-medium text-primary underline-offset-4 hover:underline lg:min-h-0"
        >
          {r.code}
        </Link>
      ),
    },
    { key: "name", header: t("batches.list.colName"), cell: (r) => r.name ?? <span className="text-ink-muted">—</span> },
    {
      key: "carrier",
      header: t("batches.transport.label"),
      cell: (r) => (
        <div className="text-right lg:text-left">
          {r.transportMode === "HAND_CARRY" ? t("enums.transportMode.HAND_CARRY") : t("enums.transportMode.CARRIER")}
          <span className="block text-xs text-ink-muted">{r.carrier ?? "—"}</span>
        </div>
      ),
    },
    {
      key: "status",
      header: t("batches.list.colStatus"),
      cell: (r) => (
        <StatusBadge
          tone={batchStatusTone(r.status)}
          label={isBatchStatus(r.status) ? t(`enums.batchStatus.${r.status}`) : r.status}
        />
      ),
    },
    { key: "ship", header: t("batches.list.colShipDate"), hideOnMobile: true, cell: (r) => formatDate(r.shipDate) },
    { key: "lines", header: t("batches.list.colLines"), align: "right", cell: (r) => r.lineCount },
    { key: "weight", header: t("batches.list.colWeight"), align: "right", cell: (r) => formatKg(r.weightKg) },
    {
      key: "shipping",
      header: t("batches.list.colFreight"),
      align: "right",
      cell: (r) => (
        <span>
          {formatVND(r.shippingVnd)}
          {r.shippingIsEstimate ? <span className="ml-1 text-xs text-ink-muted">{t("batches.list.estimate")}</span> : null}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <DialogButton
          label={t("batches.list.create")}
          title={t("batches.list.createTitle")}
          description={t("batches.list.createDesc")}
          variant="primary"
          icon={<Plus aria-hidden="true" />}
        >
          <CreateBatchForm carriers={carriers} />
        </DialogButton>
      </div>
      <DataList
        columns={columns}
        rows={rows}
        rowKey={(r) => r.id}
        caption={t("batches.list.caption")}
        empty={
          <Card>
            <EmptyState
              icon={Package}
              title={t("batches.list.emptyTitle")}
              description={t("batches.list.emptyBody")}
            />
          </Card>
        }
      />
    </div>
  );
}

function ListSkeleton() {
  return (
    <Card aria-busy="true">
      <CardHeader>
        <Skeleton className="h-5 w-40" />
      </CardHeader>
      <CardContent className="space-y-3">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-10 w-full" />
        ))}
      </CardContent>
    </Card>
  );
}

export default async function Page() {
  const t = await getT();
  return (
    <>
      <PageHeader
        title={t("nav.batches")}
        titleJa="出荷便"
        description={t("batches.list.description")}
      />
      <Suspense fallback={<ListSkeleton />}>
        <BatchList />
      </Suspense>
    </>
  );
}
