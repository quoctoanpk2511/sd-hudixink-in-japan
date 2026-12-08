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
import { batchStatusLabel, batchStatusTone, isBatchLocked, NEXT_BATCH_STATUS, type BatchStatus } from "../_lib/meta";
import { getBatch } from "../_lib/queries";

export const metadata: Metadata = { title: "Chi tiết đợt hàng" };

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string | string[] }>;
};

const ALL_TABS: { value: string; label: string; need: "write" | "report" }[] = [
  { value: "items", label: "Hàng", need: "write" },
  { value: "parcels", label: "Thùng", need: "write" },
  { value: "costs", label: "Chi phí & cước", need: "write" },
  { value: "report", label: "Báo cáo", need: "report" },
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
  const [{ id }, sp, user] = await Promise.all([params, searchParams, getSessionUser()]);
  const canWrite = can(user, "batch.write");
  const canReport = can(user, "report.revenue");
  if (!canWrite && !canReport) return <AccessDenied />;
  if (!idSchema().safeParse(id).success) notFound();

  const batch = await getBatch(id);
  if (!batch) notFound();

  const tabs: TabItem[] = ALL_TABS.filter((t) => (t.need === "write" ? canWrite : canReport)).map(
    ({ value, label }) => ({ value, label }),
  );
  const requested = Array.isArray(sp.tab) ? sp.tab[0] : sp.tab;
  const active = tabs.find((t) => t.value === requested)?.value ?? tabs[0].value;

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
        description={[batch.name, batch.carriers?.name, batch.tracking_no ? `Vận đơn ${batch.tracking_no}` : null]
          .filter(Boolean)
          .join(" · ") || "Đợt hàng"}
      />

      <div className="mb-6 flex flex-wrap items-center gap-3">
        <StatusBadge tone={batchStatusTone(batch.status)} label={batchStatusLabel(batch.status)} />
        {canWrite && next ? (
          <ActionForm action={setBatchStatusAction} className="inline-block" messageClassName="mt-2">
            <input type="hidden" name="batchId" value={batch.id} />
            <SubmitButton variant="outline" size="sm" pendingLabel="Đang cập nhật…">
              {next.label}
            </SubmitButton>
          </ActionForm>
        ) : null}
        {canClose ? (
          <DialogButton
            label="Đóng sổ đợt"
            title="Đóng sổ đợt hàng?"
            description="Sau khi đóng sổ, đợt, thùng, chi phí và chi phí thực tế của các dòng không sửa được nữa."
            variant="danger"
            size="sm"
            icon={<Lock aria-hidden="true" />}
            closeText="Để sau"
          >
            <ActionForm action={closeBatchAction}>
              <input type="hidden" name="batchId" value={batch.id} />
              <p className="text-sm text-ink-muted">
                Hãy chắc chắn đã bấm “Tính lại &amp; phân bổ” và kiểm tra báo cáo của đợt <strong>{batch.code}</strong>.
              </p>
              <SubmitButton variant="danger" pendingLabel="Đang đóng sổ…" className="w-full sm:w-auto">
                Xác nhận đóng sổ
              </SubmitButton>
            </ActionForm>
          </DialogButton>
        ) : null}
      </div>

      {locked ? (
        <Alert variant="info" title={batch.status === "CLOSED" ? "Đợt đã đóng sổ" : "Đợt đã huỷ"} className="mb-6">
          Đợt chỉ còn ở chế độ xem. Không thể sửa thông tin, thùng, chi phí hay phân bổ.
        </Alert>
      ) : null}

      <Tabs
        items={tabs}
        active={active}
        basePath={`/batches/${batch.id}`}
        label="Các phần của đợt hàng"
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
