"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { PackageX } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { MoneyInput } from "@/components/ui/money-input";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import { Textarea } from "@/components/ui/textarea";
import { useT } from "@/i18n/client";
import { COST_CURRENCY_FIELD, costFactor, costSymbol, formatCost, type CostCurrency } from "@/lib/cost-currency";
import { formatVND } from "@/lib/format";
import { purchaseFormAction } from "../actions";
import { purchaseTotals, type LineGroup, type PurchasableLine } from "../_lib/purchase-logic";

export type VendorOption = { id: string; name: string };

export function PurchaseForm({
  groups,
  vendors,
  fxRate,
  currency,
  today,
  canSettings,
  canMarkOutOfStock,
  initialVendorId = "",
  initialSelectedIds = [],
}: {
  groups: LineGroup<PurchasableLine>[];
  vendors: VendorOption[];
  /** Tỷ giá hiện hành (chỉ dùng khi tiền tệ giá mua là JPY). */
  fxRate: number;
  /** Tiền tệ nhập giá mua hiện hành (cài đặt). */
  currency: CostCurrency;
  today: string;
  canSettings: boolean;
  canMarkOutOfStock: boolean;
  /** Mở từ "Danh sách đi mua": cửa hàng và các dòng đã chọn sẵn. */
  initialVendorId?: string;
  initialSelectedIds?: string[];
}) {
  const t = useT();
  const [state, action, pending] = useActionState(purchaseFormAction, null);
  const all = groups.flatMap((g) => g.lines);
  const [selected, setSelected] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(initialSelectedIds.map((id) => [id, true])),
  );
  const [costs, setCosts] = useState<Record<string, number | null>>(() =>
    Object.fromEntries(all.map((l) => [l.id, l.refCostJpy])),
  );
  const [vendorId, setVendorId] = useState(initialVendorId);
  const [date, setDate] = useState(today);
  const [note, setNote] = useState("");

  const chosen = all.filter((l) => selected[l.id]);
  const totals = purchaseTotals(
    chosen.map((l) => ({ qty: l.qty, unitCostJpy: costs[l.id] ?? null })),
    costFactor(currency, fxRate),
  );
  const fieldErrors = state && !state.ok ? (state.fieldErrors ?? {}) : {};

  function toggleGroup(lines: PurchasableLine[], on: boolean) {
    setSelected((s) => ({ ...s, ...Object.fromEntries(lines.map((l) => [l.id, on])) }));
  }

  return (
    <form
      action={action}
      onKeyDown={(e) => {
        if (e.key === "Enter" && e.target instanceof HTMLInputElement) e.preventDefault();
      }}
      className="space-y-6 pb-28"
    >
      <input type="hidden" name={COST_CURRENCY_FIELD} value={currency} />
      {currency === "JPY" ? (
      <Alert variant="info" title={t("purchases.form.fxTitle", { rate: formatVND(fxRate) })}>
        {t("purchases.form.fxBody")}{" "}
        {canSettings ? (
          <>
            {t("purchases.form.fxUpdateAt")}{" "}
            <Link href="/settings" className="font-medium underline underline-offset-4">
              {t("nav.settings")}
            </Link>
            .
          </>
        ) : (
          t("purchases.form.fxAskAdmin")
        )}
      </Alert>
      ) : null}

      {state && !state.ok ? <Alert variant="error">{state.error}</Alert> : null}
      {state?.ok && state.message ? <Alert variant="success">{state.message}</Alert> : null}

      <section className="grid gap-4 rounded-lg border border-line bg-card p-4 shadow-card sm:grid-cols-2">
        <Field label={t("term.vendor")} hint={t("purchases.form.vendorHint")} error={fieldErrors.vendorId}>
          <Select name="vendorId" value={vendorId} onChange={(e) => setVendorId(e.target.value)}>
            <option value="">{t("purchases.form.chooseVendor")}</option>
            {vendors.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("purchases.form.purchaseDate")} required error={fieldErrors.purchaseDate}>
          <Input type="date" name="purchaseDate" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label={t("common.note")} className="sm:col-span-2">
          <Textarea name="note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </section>

      {groups.map((g) => {
        const allOn = g.lines.every((l) => selected[l.id]);
        return (
          <section
            key={g.key}
            aria-labelledby={`g-${g.key}`}
            className="overflow-hidden rounded-lg border border-line bg-card shadow-card"
          >
            <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface/60 px-4 py-2">
              <h2 id={`g-${g.key}`} className="font-serif text-base font-semibold text-ink">
                {g.name}
                <span className="ml-2 text-sm font-normal text-ink-muted">{t("purchases.form.groupTotal", { n: g.totalQty })}</span>
              </h2>
              <Checkbox
                label={t("purchases.form.selectGroup")}
                checked={allOn}
                onChange={(e) => toggleGroup(g.lines, e.currentTarget.checked)}
              />
            </header>
            <ul className="divide-y divide-line">
              {g.lines.map((l) => (
                <li key={l.id} className="flex flex-wrap items-start gap-x-3 gap-y-2 px-4 py-3">
                  <Checkbox
                    name="ids"
                    value={l.id}
                    checked={!!selected[l.id]}
                    onChange={(e) => {
                      const on = e.currentTarget.checked;
                      setSelected((s) => ({ ...s, [l.id]: on }));
                    }}
                    aria-label={t("purchases.form.selectLine", { name: l.name, customer: l.customerName })}
                    className="-ml-1 shrink-0"
                  />
                  <div className="min-w-0 flex-1 basis-40 pt-2.5">
                    <p className="font-medium text-ink">
                      {l.customerName} <span className="font-normal text-ink-muted">× {l.qty}</span>
                    </p>
                    <p className="text-xs text-ink-muted tabular-nums">{l.soNumber}</p>
                  </div>
                  <input type="hidden" name={`qty:${l.id}`} value={l.qty} />
                  <div className="flex w-full items-end gap-2 sm:w-auto">
                    <div className="min-w-0 flex-1 sm:w-44">
                      <label htmlFor={`cost-${l.id}`} className="text-xs text-ink-muted">
                        {t("purchases.form.unitCost", { symbol: costSymbol(currency) })}
                      </label>
                      <MoneyInput
                        id={`cost-${l.id}`}
                        name={`cost:${l.id}`}
                        suffix={costSymbol(currency)}
                        defaultValue={l.refCostJpy}
                        onValueChange={(v) => setCosts((c) => ({ ...c, [l.id]: v }))}
                      />
                    </div>
                    {canMarkOutOfStock ? (
                      <Button
                        type="submit"
                        name="intent"
                        value={`oos:${l.id}`}
                        variant="outline"
                        disabled={pending}
                        aria-label={t("purchases.form.markOos", { name: l.name, customer: l.customerName })}
                        formNoValidate
                      >
                        <PackageX aria-hidden="true" /> {t("itemStatus.OUT_OF_STOCK")}
                      </Button>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        );
      })}

      <div className="fixed inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-20 border-t border-line-strong bg-card/95 px-4 py-3 backdrop-blur lg:bottom-0 lg:left-64">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
          <p className="text-sm" aria-live="polite">
            <strong>{t("ui.selectedCount", { n: chosen.length })}</strong> ·{" "}
            <strong className="tabular-nums">{formatCost(totals.amount, currency)}</strong>
            {currency === "JPY" ? (
              <>
                {" "}
                <span className="text-ink-muted tabular-nums">≈ {formatVND(totals.vnd)}</span>
              </>
            ) : null}
            {totals.missingCost > 0 ? (
              <span className="ml-2 text-yamabuki-ink">{t("purchases.form.missingCost", { n: totals.missingCost })}</span>
            ) : null}
          </p>
          <SubmitButton
            name="intent"
            value="create"
            disabled={chosen.length === 0 || totals.missingCost > 0 || pending}
            pendingLabel={t("purchases.form.submitting")}
            className="max-sm:w-full"
          >
            {t("purchases.form.submit")}
          </SubmitButton>
        </div>
      </div>
    </form>
  );
}
