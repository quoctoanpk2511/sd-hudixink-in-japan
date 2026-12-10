import { Plus } from "lucide-react";
import { DataList, type DataColumn } from "@/components/data/data-list";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusBadge } from "@/components/ui/status-badge";
import { Package } from "lucide-react";
import { getT } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { ITEM_STATUS_TONE, isItemStatus } from "@/lib/order-status";
import { formatKg, isBatchLocked } from "../_lib/meta";
import type { BatchRow } from "../_lib/queries";
import { AssignItemsForm, type AssignRow } from "./assign-items-form";
import { DialogButton } from "./dialog-button";
import { ITEMS_FORM_ID, ItemsBulkControls } from "./items-bulk-controls";

type Item = {
  id: string;
  so_number: string;
  line_no: number;
  customer_name: string | null;
  requested_text: string;
  product_name: string | null;
  variant_label: string | null;
  qty: number;
  status: string;
  weight_g: number | null;
};

function productLabel(i: Pick<Item, "product_name" | "variant_label" | "requested_text">) {
  if (!i.product_name) return i.requested_text;
  return i.variant_label ? `${i.product_name} (${i.variant_label})` : i.product_name;
}

export async function ItemsTab({
  batch,
  permissions,
}: {
  batch: BatchRow;
  permissions: { canWrite: boolean; canJp: boolean; canVn: boolean };
}) {
  const [supabase, t] = await Promise.all([createClient(), getT()]);
  const locked = isBatchLocked(batch.status);
  const editable = permissions.canWrite && !locked;

  const [itemsRes, candidatesRes] = await Promise.all([
    supabase
      .from("v_order_item_details")
      .select("id, so_number, line_no, customer_name, requested_text, product_name, variant_label, qty, status, weight_g")
      .eq("batch_id", batch.id)
      // Dòng đã chuyển khách: hàng giờ nằm ở dòng mới của khách nhận (cùng đợt) — không liệt kê hai lần.
      .neq("status", "TRANSFERRED")
      .order("so_number")
      .order("line_no"),
    editable
      ? supabase
          .from("v_order_item_details")
          .select("id, so_number, line_no, customer_name, requested_text, product_name, variant_label, qty")
          .eq("status", "PURCHASED")
          .is("batch_id", null)
          .order("so_number")
          .order("line_no")
          .limit(200)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (itemsRes.error) throw itemsRes.error;
  if (candidatesRes.error) throw candidatesRes.error;

  const items = (itemsRes.data ?? []) as Item[];
  const candidates: AssignRow[] = (candidatesRes.data ?? []).map((c) => ({
    id: c.id,
    soNumber: c.so_number,
    customer: c.customer_name ?? "—",
    product: productLabel(c),
    qty: c.qty,
  }));

  const columns: DataColumn<Item>[] = [
    {
      key: "product",
      header: t("term.material"),
      primary: true,
      cell: (i) => (
        <span className="block min-w-0">
          <span className="block">{productLabel(i)}</span>
          {i.product_name && i.requested_text !== i.product_name ? (
            <span className="block text-xs text-ink-muted">{t("batches.items.requestedBy", { text: i.requested_text })}</span>
          ) : null}
        </span>
      ),
    },
    { key: "so", header: t("batches.items.colOrder"), cell: (i) => t("batches.items.orderLine", { so: i.so_number, n: i.line_no }) },
    { key: "customer", header: t("term.customer"), cell: (i) => i.customer_name ?? "—" },
    { key: "qty", header: t("batches.items.colQty"), align: "right", cell: (i) => i.qty },
    {
      key: "weight",
      header: t("batches.items.colWeight"),
      align: "right",
      hideOnMobile: true,
      cell: (i) => (i.weight_g != null ? formatKg((i.weight_g * i.qty) / 1000) : <span className="text-ink-muted">—</span>),
    },
    {
      key: "status",
      header: t("batches.list.colStatus"),
      cell: (i) =>
        isItemStatus(i.status) ? (
          <StatusBadge tone={ITEM_STATUS_TONE[i.status]} label={t(`itemStatus.${i.status}`)} />
        ) : (
          i.status
        ),
    },
  ];

  const canBulk = !locked && (permissions.canWrite || permissions.canJp || permissions.canVn);

  return (
    <div className="space-y-4">
      {editable ? (
        <div className="flex justify-end">
          <DialogButton
            label={t("batches.items.add")}
            title={t("batches.items.addTitle")}
            description={t("batches.items.addDesc")}
            variant="primary"
            icon={<Plus aria-hidden="true" />}
          >
            <AssignItemsForm batchId={batch.id} rows={candidates} />
          </DialogButton>
        </div>
      ) : null}
      {canBulk ? (
        <ItemsBulkControls
          batchId={batch.id}
          canWrite={permissions.canWrite}
          canJp={permissions.canJp}
          canVn={permissions.canVn}
        />
      ) : null}
      <DataList
        columns={columns}
        rows={items}
        rowKey={(i) => i.id}
        caption={t("batches.items.caption", { code: batch.code })}
        selectable={canBulk ? { name: "ids", formId: ITEMS_FORM_ID } : undefined}
        empty={
          <Card>
            <EmptyState
              icon={Package}
              title={t("batches.items.emptyTitle")}
              description={editable ? t("batches.items.emptyBody") : undefined}
            />
          </Card>
        }
      />
    </div>
  );
}
