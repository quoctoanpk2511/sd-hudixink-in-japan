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
import { getT } from "@/i18n/server";
import { formatVND } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { deleteBatchCostAction, recalculateBatchAction, saveBatchCostAction, setItemActualCostsAction } from "../actions";
import { BATCH_COST_KINDS, formatKg, isBatchLocked } from "../_lib/meta";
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
  const [supabase, t] = await Promise.all([createClient(), getT()]);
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
          <CardTitle>{t("batches.costs.freightTitle")}</CardTitle>
          <CardDescription>
            {t("batches.costs.freightDesc")}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label={t("batches.costs.chargeable")} value={formatKg(batch.chargeable_weight_kg)} />
            <StatCard label={t("batches.costs.calculated")} value={formatVND(batch.shipping_calculated_vnd)} />
            <StatCard label={t("batches.costs.actual")} value={formatVND(batch.shipping_actual_vnd)} tone="ai" />
            <StatCard
              label={t("batches.costs.diff")}
              value={formatVND(diff)}
              tone={diff == null ? "neutral" : diff > 0 ? "shu" : "matcha"}
            />
          </div>
          {batch.shipping_actual_vnd == null ? (
            <Alert variant="warning">
              {t("batches.costs.noActual")}
            </Alert>
          ) : null}
          {!locked ? (
            <ActionForm action={recalculateBatchAction}>
              <input type="hidden" name="batchId" value={batch.id} />
              <SubmitButton pendingLabel={t("batches.costs.calculating")} className="w-full sm:w-auto">
                <Calculator aria-hidden="true" />
                {t("batches.costs.recalc")}
              </SubmitButton>
            </ActionForm>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("batches.costs.infoTitle")}</CardTitle>
        </CardHeader>
        <CardContent>
          <BatchSettingsForm batch={batch} carriers={carriers} locked={locked} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("batches.costs.costsTitle")}</CardTitle>
          <CardDescription>{t("batches.costs.costsDesc")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {!canViewCost ? (
            <Alert variant="info">{t("batches.costs.noViewCost")}</Alert>
          ) : costs.length === 0 ? (
            <p className="text-sm text-ink-muted">{t("batches.costs.noCosts")}</p>
          ) : (
            <Table caption={t("batches.costs.costsTitle")}>
              <THead>
                <tr>
                  <THeadCell>{t("batches.costs.colKind")}</THeadCell>
                  <THeadCell align="right">{t("batches.costs.colAmount")}</THeadCell>
                  <THeadCell>{t("common.note")}</THeadCell>
                  {!locked ? <THeadCell align="right">{t("batches.costs.colDelete")}</THeadCell> : null}
                </tr>
              </THead>
              <TBody>
                {costs.map((c) => (
                  <TRow key={c.id}>
                    <TCell>{(BATCH_COST_KINDS as readonly string[]).includes(c.type) ? t(`enums.batchCostKind.${c.type as (typeof BATCH_COST_KINDS)[number]}`) : c.type}</TCell>
                    <TCell align="right">{formatVND(c.amount_vnd)}</TCell>
                    <TCell>{c.note ?? "—"}</TCell>
                    {!locked ? (
                      <TCell align="right">
                        <DeleteButton
                          action={deleteBatchCostAction}
                          batchId={batch.id}
                          idName="costId"
                          idValue={c.id}
                          label={t("batches.costs.deleteCost")}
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
              <Field label={t("batches.costs.kind")}>
                <Select name="kind" defaultValue="packing">
                  {BATCH_COST_KINDS.map((k) => (
                    <option key={k} value={k}>
                      {t(`enums.batchCostKind.${k}`)}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={t("batches.costs.colAmount")} required>
                <MoneyInput name="amountVnd" />
              </Field>
              <Field label={t("common.note")}>
                <Input name="note" maxLength={500} autoComplete="off" />
              </Field>
              <div className="flex items-end lg:pt-[1.625rem]">
                <SubmitButton pendingLabel={t("batches.costs.adding")} className="w-full">
                  {t("batches.costs.addCost")}
                </SubmitButton>
              </div>
            </ActionForm>
          ) : null}
        </CardContent>
      </Card>

      {manual ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("batches.costs.manualTitle")}</CardTitle>
            <CardDescription>
              {t("batches.costs.manualDesc")}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {items.length === 0 ? (
              <p className="text-sm text-ink-muted">{t("batches.costs.manualEmpty")}</p>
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
                          {t(i.shipping_override ? "batches.costs.itemMetaManual" : "batches.costs.itemMeta", {
                            so: i.so_number,
                            customer: i.customer_name ?? "—",
                            qty: i.qty,
                          })}
                        </p>
                      </div>
                      <Field label={t("batches.costs.unitFreight")}>
                        <MoneyInput name="unitShippingVnd" defaultValue={i.unit_shipping_vnd ?? 0} disabled={locked} />
                      </Field>
                      <Field label={t("batches.costs.unitPacking")}>
                        <MoneyInput name="unitPackingVnd" defaultValue={i.unit_packing_vnd ?? 0} disabled={locked} />
                      </Field>
                      {locked ? null : (
                        <SubmitButton pendingLabel={t("common.saving")} variant="outline">
                          {t("batches.costs.saveItem")}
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
