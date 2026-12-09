import { Calculator } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { MoneyInput } from "@/components/ui/money-input";
import { Select } from "@/components/ui/select";
import { StatCard } from "@/components/ui/stat-card";
import { SubmitButton } from "@/components/ui/submit-button";
import { Table, TBody, TCell, THead, THeadCell, TRow } from "@/components/ui/table";
import { formatVND } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { deleteBatchCostAction, recalculateBatchAction, saveBatchCostAction, setItemActualCostsAction } from "../actions";
import { BATCH_COST_KINDS, BATCH_COST_LABEL, formatKg, isBatchLocked } from "../_lib/meta";
import { getActiveCarriers, type BatchRow } from "../_lib/queries";
import { ActionForm } from "./action-form";
import { BatchSettingsForm } from "./batch-settings-form";
import { DeleteButton } from "./delete-button";

export async function CostsTab({
  batch,
  canWrite,
  canViewCost,
}: {
  batch: BatchRow;
  canWrite: boolean;
  canViewCost: boolean;
}) {
  const supabase = await createClient();
  const locked = isBatchLocked(batch.status) || !canWrite;
  const manual = batch.allocation_method === "manual";

  const [carriers, costsRes, itemsRes] = await Promise.all([
    getActiveCarriers(),
    canViewCost
      ? supabase.from("batch_costs").select("id, type, amount_vnd, note").eq("batch_id", batch.id).order("created_at")
      : Promise.resolve({ data: [], error: null }),
    manual
      ? supabase
          .from("v_order_item_details")
          .select("id, so_number, line_no, customer_name, requested_text, product_name, qty, unit_shipping_vnd, unit_packing_vnd, shipping_override")
          .eq("batch_id", batch.id)
          .not("status", "in", "(CANCELLED,TRANSFERRED)")
          .order("so_number")
          .order("line_no")
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (costsRes.error) throw costsRes.error;
  if (itemsRes.error) throw itemsRes.error;
  const costs = costsRes.data ?? [];
  const items = itemsRes.data ?? [];

  const diff =
    batch.shipping_actual_vnd != null && batch.shipping_calculated_vnd != null
      ? batch.shipping_actual_vnd - batch.shipping_calculated_vnd
      : null;

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Cước & phân bổ</CardTitle>
          <CardDescription>
            Cước tính ra chỉ để đối chiếu. Phân bổ xuống từng dòng luôn dùng cước thực tế.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Cân tính cước" value={formatKg(batch.chargeable_weight_kg)} />
            <StatCard label="Cước tính ra" value={formatVND(batch.shipping_calculated_vnd)} />
            <StatCard label="Cước thực tế" value={formatVND(batch.shipping_actual_vnd)} tone="ai" />
            <StatCard
              label="Chênh lệch (thực tế − tính ra)"
              value={formatVND(diff)}
              tone={diff == null ? "neutral" : diff > 0 ? "shu" : "matcha"}
            />
          </div>
          {batch.shipping_actual_vnd == null ? (
            <Alert variant="warning">
              Chưa nhập cước thực tế nên chưa phân bổ cước xuống từng dòng. Nhập ở phần “Thông tin đợt” bên dưới.
            </Alert>
          ) : null}
          {!locked ? (
            <ActionForm action={recalculateBatchAction}>
              <input type="hidden" name="batchId" value={batch.id} />
              <SubmitButton pendingLabel="Đang tính…" className="w-full sm:w-auto">
                <Calculator aria-hidden="true" />
                Tính lại &amp; phân bổ
              </SubmitButton>
            </ActionForm>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Thông tin đợt</CardTitle>
        </CardHeader>
        <CardContent>
          <BatchSettingsForm batch={batch} carriers={carriers} locked={locked} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Chi phí đợt</CardTitle>
          <CardDescription>Đóng gói, hải quan (mặc định không có) và chi phí khác — phân bổ xuống dòng khi tính lại.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {!canViewCost ? (
            <Alert variant="info">Bạn không có quyền xem chi phí, nên danh sách chi phí đang ẩn.</Alert>
          ) : costs.length === 0 ? (
            <p className="text-sm text-ink-muted">Chưa có chi phí nào.</p>
          ) : (
            <Table caption="Chi phí đợt">
              <THead>
                <tr>
                  <THeadCell>Loại</THeadCell>
                  <THeadCell align="right">Số tiền</THeadCell>
                  <THeadCell>Ghi chú</THeadCell>
                  {!locked ? <THeadCell align="right">Xoá</THeadCell> : null}
                </tr>
              </THead>
              <TBody>
                {costs.map((c) => (
                  <TRow key={c.id}>
                    <TCell>{BATCH_COST_LABEL[c.type as keyof typeof BATCH_COST_LABEL] ?? c.type}</TCell>
                    <TCell align="right">{formatVND(c.amount_vnd)}</TCell>
                    <TCell>{c.note ?? "—"}</TCell>
                    {!locked ? (
                      <TCell align="right">
                        <DeleteButton
                          action={deleteBatchCostAction}
                          batchId={batch.id}
                          idName="costId"
                          idValue={c.id}
                          label="Xoá chi phí"
                        />
                      </TCell>
                    ) : null}
                  </TRow>
                ))}
              </TBody>
            </Table>
          )}
          {!locked ? (
            <ActionForm
              action={saveBatchCostAction}
              resetOnSuccess
              className="grid gap-3 border-t border-line pt-4 sm:grid-cols-2 lg:grid-cols-4 lg:items-start"
            >
              <input type="hidden" name="batchId" value={batch.id} />
              <Field label="Loại chi phí">
                <Select name="kind" defaultValue="packing">
                  {BATCH_COST_KINDS.map((k) => (
                    <option key={k} value={k}>
                      {BATCH_COST_LABEL[k]}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Số tiền" required>
                <MoneyInput name="amountVnd" />
              </Field>
              <Field label="Ghi chú">
                <Input name="note" maxLength={500} autoComplete="off" />
              </Field>
              <div className="flex items-end lg:pt-[1.625rem]">
                <SubmitButton pendingLabel="Đang thêm…" className="w-full">
                  Thêm chi phí
                </SubmitButton>
              </div>
            </ActionForm>
          ) : null}
        </CardContent>
      </Card>

      {manual ? (
        <Card>
          <CardHeader>
            <CardTitle>Nhập tay chi phí từng dòng</CardTitle>
            <CardDescription>
              Chế độ phân bổ “Nhập tay”: điền cước và đóng gói mỗi đơn vị; dòng đã nhập tay được giữ nguyên khi tính lại.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {items.length === 0 ? (
              <p className="text-sm text-ink-muted">Đợt chưa có dòng hàng.</p>
            ) : (
              <ul className="divide-y divide-line">
                {items.map((i) => (
                  <li key={i.id} className="py-3">
                    <ActionForm
                      action={setItemActualCostsAction}
                      className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_12rem_12rem_auto] lg:items-end"
                    >
                      <input type="hidden" name="batchId" value={batch.id} />
                      <input type="hidden" name="orderItemId" value={i.id} />
                      <div className="min-w-0 sm:col-span-2 lg:col-span-1">
                        <p className="truncate text-sm font-medium">{i.product_name ?? i.requested_text}</p>
                        <p className="text-xs text-ink-muted">
                          {i.so_number} · {i.customer_name ?? "—"} · SL {i.qty}
                          {i.shipping_override ? " · đã nhập tay" : ""}
                        </p>
                      </div>
                      <Field label="Cước / đv">
                        <MoneyInput name="unitShippingVnd" defaultValue={i.unit_shipping_vnd ?? 0} disabled={locked} />
                      </Field>
                      <Field label="Đóng gói / đv">
                        <MoneyInput name="unitPackingVnd" defaultValue={i.unit_packing_vnd ?? 0} disabled={locked} />
                      </Field>
                      {locked ? null : (
                        <SubmitButton pendingLabel="Đang lưu…" variant="outline">
                          Lưu dòng
                        </SubmitButton>
                      )}
                    </ActionForm>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
