import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Lock } from "lucide-react";
import { AccessDenied } from "@/components/layout/access-denied";
import { PageHeader } from "@/components/layout/page-header";
import { getSessionUser } from "@/components/layout/session";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/ui/status-badge";
import { Tabs, type TabItem } from "@/components/ui/tabs";
import { getT } from "@/i18n/server";
import { can } from "@/lib/auth";
import { id as idSchema } from "@/lib/schemas/common";
import { ActionForm } from "../_components/action-form";
import { CostsTab } from "../_components/costs-tab";
import { DialogButton } from "../_components/dialog-button";
import { ItemsTab } from "../_components/items-tab";
import { ParcelsTab } from "../_components/parcels-tab";
import { ReportTab } from "../_components/report-tab";
import { SubmitButton } from "@/components/ui/submit-button";
import { closeBatchAction, setBatchStatusAction } from "../actions";
import { batchStatusTone, isBatchLocked, isBatchStatus, NEXT_BATCH_STATUS, type BatchStatus } from "../_lib/meta";
import { getBatch } from "../_lib/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("batches.detail.metaTitle") };
}

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string | string[] }>;
};

const ALL_TABS: { value: string; labelKey: "batches.detail.tabItems" | "batches.detail.tabParcels" | "batches.detail.tabCosts" | "nav.reports"; need: "write" | "report" }[] = [
  { value: "items", labelKey: "batches.detail.tabItems", need: "write" },
  { value: "parcels", labelKey: "batches.detail.tabParcels", need: "write" },
  { value: "costs", labelKey: "batches.detail.tabCosts", need: "write" },
  { value: "report", labelKey: "nav.reports", need: "report" },
];

function TabSkeleton() {
  return (
    <Card aria-busy="true">
      <CardHeader>
        <Skeleton className="h-5 w-48" />
      </CardHeader>
      <CardContent className="space-y-3">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-10 w-full" />
        ))}
      </CardContent>
    </Card>
  );
}

async function BatchDetail({ params, searchParams }: Props) {
  const [{ id }, sp, user, t] = await Promise.all([params, searchParams, getSessionUser(), getT()]);
  const canWrite = can(user, "batch.write");
  const canReport = can(user, "report.revenue");
  if (!canWrite && !canReport) return <AccessDenied />;
  if (!idSchema().safeParse(id).success) notFound();

  const batch = await getBatch(id);
  if (!batch) notFound();

  const tabs: TabItem[] = ALL_TABS.filter((tab) => (tab.need === "write" ? canWrite : canReport)).map(
    ({ value, labelKey }) => ({ value, label: t(labelKey) }),
  );
  const requested = Array.isArray(sp.tab) ? sp.tab[0] : sp.tab;
  const active = tabs.find((tab) => tab.value === requested)?.value ?? tabs[0].value;

  const locked = isBatchLocked(batch.status);
  const next = NEXT_BATCH_STATUS[batch.status as BatchStatus];
  const canClose = can(user, "batch.close") && !locked;
  const canViewCost = can(user, "finance.view_cost");
  const canViewProfit = can(user, "finance.view_profit");

  return (
    <>
      <PageHeader
        title={batch.code}
        titleJa="出荷便"
        description={
          (batch.transport_mode === "HAND_CARRY"
            ? [batch.name, t("enums.transportMode.HAND_CARRY"), batch.courier_name, batch.courier_phone, batch.flight_no]
            : [batch.name, batch.carriers?.name, batch.tracking_no ? t("batches.detail.tracking", { no: batch.tracking_no }) : null]
          )
            .filter(Boolean)
            .join(" · ") || t("batches.detail.fallbackDescription")
        }
      />

      <div className="mb-6 flex flex-wrap items-center gap-3">
        <StatusBadge tone={batchStatusTone(batch.status)} label={isBatchStatus(batch.status) ? t(`enums.batchStatus.${batch.status}`) : batch.status} />
        {canWrite && next ? (
          <ActionForm action={setBatchStatusAction} className="inline-block" messageClassName="mt-2">
            <input type="hidden" name="batchId" value={batch.id} />
            <SubmitButton variant="outline" size="sm" pendingLabel={t("batches.detail.updating")}>
              {t(next.labelKey)}
            </SubmitButton>
          </ActionForm>
        ) : null}
        {canClose ? (
          <DialogButton
            label={t("batches.detail.close")}
            title={t("batches.detail.closeTitle")}
            description={t("batches.detail.closeDesc")}
            variant="danger"
            size="sm"
            icon={<Lock aria-hidden="true" />}
            closeText={t("batches.detail.closeLater")}
          >
            <ActionForm action={closeBatchAction}>
              <input type="hidden" name="batchId" value={batch.id} />
              <p className="text-sm text-ink-muted">
                {t("batches.detail.closeHint")} <strong>{batch.code}</strong>.
              </p>
              <SubmitButton variant="danger" pendingLabel={t("batches.detail.closing")} className="w-full sm:w-auto">
                {t("batches.detail.closeConfirm")}
              </SubmitButton>
            </ActionForm>
          </DialogButton>
        ) : null}
      </div>

      {locked ? (
        <Alert variant="info" title={batch.status === "CLOSED" ? t("batches.detail.lockedClosed") : t("batches.detail.lockedCancelled")}
          className="mb-6"
        >
          {t("batches.detail.lockedBody")}
        </Alert>
      ) : null}

      <Tabs
        items={tabs}
        active={active}
        basePath={`/batches/${batch.id}`}
        label={t("batches.detail.tabsLabel")}
        className="mb-6"
      />

      <Suspense key={active} fallback={<TabSkeleton />}>
        {active === "items" ? (
          <ItemsTab
            batch={batch}
            permissions={{
              canWrite,
              canJp: can(user, "status.jp"),
              canVn: can(user, "status.vn"),
            }}
          />
        ) : active === "parcels" ? (
          <ParcelsTab batch={batch} canWrite={canWrite} />
        ) : active === "costs" ? (
          <CostsTab batch={batch} canWrite={canWrite} canViewCost={canViewCost} />
        ) : (
          <ReportTab batch={batch} canViewCost={canViewCost} canViewProfit={canViewProfit} />
        )}
      </Suspense>
    </>
  );
}

function DetailSkeleton() {
  return (
    <div aria-busy="true">
      <div className="mb-8">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="mt-3 h-4 w-72 max-w-full" />
        <div className="mt-5 h-px bg-line" />
      </div>
      <Skeleton className="mb-6 h-11 w-full max-w-md" />
      <TabSkeleton />
    </div>
  );
}

export default function Page(props: Props) {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <BatchDetail {...props} />
    </Suspense>
  );
}
