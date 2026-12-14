"use client";

import { Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { Input } from "@/components/ui/input";
import { MoneyInput } from "@/components/ui/money-input";
import { SubmitButton } from "@/components/ui/submit-button";
import { useT } from "@/i18n/client";
import type { ActionResult } from "@/lib/action-result";
import { costSymbol, formatCost, type CostCurrency } from "@/lib/cost-currency";
import { formatVND } from "@/lib/format";
import { ConfirmActionButton } from "./confirm-action-button";
import { JanInput } from "./jan-input";
import { useEntityAction } from "./use-entity-action";

export type VariantView = {
  id: string;
  variantSku: string;
  label: string;
  janCode: string | null;
  weightG: number | null;
  /** undefined = người dùng không có quyền xem giá vốn (không được gửi xuống client). */
  refCostJpy?: number | null;
  /** Tiền tệ của refCostJpy (DB lưu riêng); thiếu = theo chế độ hiện hành. */
  refCostCurrency?: CostCurrency;
  lastPriceVnd: number | null;
  isActive: boolean;
  aliases: { id: string; alias: string }[];
};

type Action = (fd: FormData) => Promise<ActionResult<unknown>>;

export function VariantCard({
  productId,
  variant,
  canWrite,
  canCost,
  costCurrency,
  saveAction,
  addAliasAction,
  deleteAliasAction,
}: {
  productId: string;
  variant?: VariantView;
  canWrite: boolean;
  canCost: boolean;
  /** Tiền tệ của giá vốn tham khảo (cài đặt tiền tệ giá mua). */
  costCurrency: CostCurrency;
  saveAction: Action;
  addAliasAction: Action;
  deleteAliasAction: Action;
}) {
  const t = useT();
  // Giá tham khảo đã lưu có thể ở tiền tệ khác chế độ hiện hành; sửa số thì DB ghi lại theo chế độ hiện hành.
  const storedCurrency: CostCurrency = variant?.refCostJpy != null ? (variant.refCostCurrency ?? costCurrency) : costCurrency;
  const f = useEntityAction(saveAction, { resetOnSuccess: !variant });
  const a = useEntityAction(addAliasAction, { resetOnSuccess: true });

  if (!canWrite && variant) {
    return (
      <div className="rounded-lg border border-line p-4">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-medium">{variant.label}</h3>
          <span className="text-xs text-ink-muted tabular-nums">{variant.variantSku}</span>
          {!variant.isActive ? <Badge variant="neutral">{t("masterData.product.discontinued")}</Badge> : null}
        </div>
        <dl className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-4">
          <Info label={t("masterData.product.variant.janCode")} value={variant.janCode} />
          <Info label={t("masterData.product.variant.weight")} value={variant.weightG ? `${variant.weightG} g` : null} />
          {canCost ? (
            <Info
              label={t("masterData.product.variant.refCost")}
              value={variant.refCostJpy != null ? formatCost(variant.refCostJpy, variant.refCostCurrency ?? costCurrency) : null}
            />
          ) : null}
          <Info label={t("masterData.product.variant.lastPrice")} value={variant.lastPriceVnd != null ? formatVND(variant.lastPriceVnd) : null} />
        </dl>
        {variant.aliases.length ? (
          <ul className="mt-3 flex flex-wrap gap-2" aria-label={t("masterData.product.variant.aliases")}>
            {variant.aliases.map((al) => (
              <li key={al.id}>
                <Badge variant="indigo">{al.alias}</Badge>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-line p-4">
      <form action={f.formAction} className="space-y-4" noValidate>
        <input type="hidden" name="productId" value={productId} />
        {variant ? <input type="hidden" name="id" value={variant.id} /> : null}
        {variant ? (
          <p className="text-xs text-ink-muted">
            {t("masterData.product.variant.sku")}: <span className="tabular-nums">{variant.variantSku}</span>
          </p>
        ) : null}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label={t("masterData.product.variant.label")} required error={f.error("label")}>
            <Input name="label" maxLength={100} placeholder={t("masterData.product.variant.labelPlaceholder")} defaultValue={f.val("label", variant?.label)} />
          </Field>
          <Field label={t("masterData.product.variant.janCode")} error={f.error("janCode")}>
            <JanInput name="janCode" defaultValue={f.val("janCode", variant?.janCode)} />
          </Field>
          <Field label={t("masterData.product.variant.weightG")} error={f.error("weightG")}>
            <Input name="weightG" inputMode="numeric" defaultValue={f.val("weightG", variant?.weightG)} />
          </Field>
          {canCost ? (
            <Field
              label={t("masterData.product.variant.refCost")}
              hint={
                storedCurrency !== costCurrency
                  ? t("masterData.product.variant.refCostOther", { from: costSymbol(storedCurrency), to: costSymbol(costCurrency) })
                  : undefined
              }
              error={f.error("refCostJpy")}
            >
              <MoneyInput name="refCostJpy" suffix={costSymbol(costCurrency)} defaultValue={variant?.refCostJpy ?? null} />
            </Field>
          ) : null}
        </div>
        {variant ? (
          <p className="text-sm text-ink-muted">
            {t("masterData.product.variant.lastPrice")}: <span className="font-medium text-ink">{formatVND(variant.lastPriceVnd)}</span>
          </p>
        ) : null}
        <input type="hidden" name="isActive" value="false" />
        <Checkbox name="isActive" label={t("masterData.product.onSale")} defaultChecked={f.checked("isActive", variant?.isActive ?? true)} />
        <div className="flex flex-wrap items-center gap-3">
          <SubmitButton size="sm" pendingLabel={t("common.saving")}>
            {variant ? t("masterData.product.variant.save") : t("masterData.product.variant.add")}
          </SubmitButton>
        </div>
        <FormMessage result={f.result} />
      </form>

      {variant ? (
        <div className="mt-5 border-t border-line pt-4">
          <h4 className="text-sm font-medium">{t("masterData.product.variant.aliases")}</h4>
          <p className="mt-0.5 text-xs text-ink-muted">{t("masterData.product.variant.aliasesHint")}</p>
          {variant.aliases.length ? (
            <ul className="mt-3 flex flex-wrap gap-2" aria-label={t("masterData.product.variant.aliasList")}>
              {variant.aliases.map((al) => (
                <li key={al.id} className="inline-flex items-center gap-1 rounded-md bg-primary-soft pl-3 text-sm text-primary">
                  <span>{al.alias}</span>
                  <ConfirmActionButton
                    action={deleteAliasAction}
                    fields={{ aliasId: al.id, productId }}
                    label={t("masterData.product.variant.deleteAlias", { alias: al.alias })}
                    size="icon"
                    className="size-11 lg:size-9"
                  >
                    <Trash2 aria-hidden="true" />
                  </ConfirmActionButton>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-ink-muted">{t("masterData.product.variant.noAliases")}</p>
          )}
          <form action={a.formAction} className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-start" noValidate>
            <input type="hidden" name="productId" value={productId} />
            <input type="hidden" name="variantId" value={variant.id} />
            <Field label={t("masterData.product.variant.addAlias")} error={a.error("alias")} className="flex-1">
              <Input name="alias" maxLength={200} placeholder="majorlica, kcn elixir…" defaultValue={a.val("alias", "")} />
            </Field>
            <SubmitButton size="sm" variant="outline" pendingLabel={t("masterData.product.variant.addingAlias")} className="sm:mt-6">
              {t("common.add")}
            </SubmitButton>
          </form>
          <FormMessage result={a.result} className="mt-2" />
        </div>
      ) : null}
    </div>
  );
}

function Info({ label, value }: { label: string; value: string | null }) {
  return (
    <div>
      <dt className="text-xs text-ink-muted">{label}</dt>
      <dd className="font-medium">{value ?? "—"}</dd>
    </div>
  );
}
