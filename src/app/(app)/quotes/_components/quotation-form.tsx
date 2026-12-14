"use client";

import { Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useT } from "@/i18n/client";
import { COST_CURRENCY_FIELD, costSymbol, type CostCurrency } from "@/lib/cost-currency";
import { formatVND } from "@/lib/format";
import type { OwnerOption } from "@/lib/owners";
import { OwnerSelect } from "@/components/data/owner-select";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { Input } from "@/components/ui/input";
import { MoneyInput } from "@/components/ui/money-input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { CustomerPicker } from "../../orders/_components/create-order-form";
import { PendingButton } from "../../orders/_components/pending-button";
import { fieldError, useServerForm } from "../../orders/_components/use-server-form";
import { PickedVariant, VariantSearch, variantTitle } from "../../orders/_components/variant-search";
import { ORDER_CHANNEL_CODES } from "../../orders/_lib/order-logic";
import type { CustomerHit } from "../../orders/_lib/types";
import { quotationHintAction, saveQuotationAction, type PriceHint } from "../quotation-actions";

export type QuotationRow = {
  text: string;
  picked: { variantId: string; title: string; sub?: string } | null;
  qty: string;
  cost: string;
  price: string;
  note: string;
};
type Row = QuotationRow & { key: number };

const EMPTY: QuotationRow = { text: "", picked: null, qty: "1", cost: "", price: "", note: "" };
const num = (v: string) => (v === "" ? null : Number(v));

function ItemRow({
  row,
  index,
  customerId,
  showCost,
  currency,
  canRemove,
  onChange,
  onRemove,
}: {
  row: Row;
  index: number;
  customerId: string;
  showCost: boolean;
  currency: CostCurrency;
  canRemove: boolean;
  onChange: (patch: Partial<QuotationRow>) => void;
  onRemove: () => void;
}) {
  const t = useT();
  const n = index + 1;
  const variantId = row.picked?.variantId ?? "";
  const hintKey = customerId && variantId ? `${customerId}|${variantId}|${row.cost}` : "";
  const [hint, setHint] = useState<{ key: string; data: PriceHint | null } | null>(null);
  // Đổi giá từ ngoài ô nhập (nút "Dùng giá này", chọn sản phẩm) thì dựng lại MoneyInput.
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!hintKey) return;
    let stale = false;
    const timer = setTimeout(async () => {
      const r = await quotationHintAction({ customerId, variantId, costJpy: row.cost });
      if (!stale) setHint({ key: hintKey, data: r.ok ? r.data : null });
    }, 400);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [hintKey, customerId, variantId, row.cost]);

  const suggested = hint && hint.key === hintKey ? hint.data : null;
  const price = num(row.price);

  return (
    <li className="space-y-3 rounded-lg border border-line bg-card p-3 shadow-card sm:p-4">
      <div className="flex items-start gap-2">
        <span className="mt-2.5 inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-surface text-xs font-medium text-ink-muted">
          {n}
        </span>
        <div className="min-w-0 flex-1 space-y-3">
          {row.picked ? (
            <div className="space-y-1">
              <PickedVariant
                title={t("orders.editor.matched", { name: row.picked.title })}
                sub={row.picked.sub}
                onClear={() => onChange({ picked: null, text: row.text === row.picked?.title ? "" : row.text })}
              />
              {row.text && row.text !== row.picked.title ? (
                <p className="text-xs break-words text-ink-muted">
                  {t("orders.dialog.customerText")}
                  {row.text}
                </p>
              ) : null}
            </div>
          ) : (
            <div className="space-y-1">
              <VariantSearch
                value={row.text}
                onValueChange={(text) => onChange({ text })}
                ariaLabel={t("orders.editor.requestAria", { n })}
                onPick={(h) => {
                  const title = variantTitle(h);
                  onChange({
                    picked: {
                      variantId: h.variantId,
                      title,
                      sub: [h.brandName, h.variantSku ?? h.sku].filter(Boolean).join(" · "),
                    },
                    text: row.text.trim() || title,
                    ...(showCost && !row.cost && h.refCostJpy != null && h.refCostCurrency === currency ?{ cost: String(h.refCostJpy) } : {}),
                  });
                  setVersion((v) => v + 1);
                }}
              />
              {row.text.trim() ? <p className="text-xs text-yamabuki-ink">{t("quotes.qt.unmatched")}</p> : null}
            </div>
          )}

          <div className={`grid gap-3 ${showCost ? "sm:grid-cols-[5.5rem_1fr_1fr]" : "sm:grid-cols-[5.5rem_1fr]"}`} key={version}>
            <Field label={t("orders.qtyShort")}>
              <Input
                type="number"
                inputMode="numeric"
                min={1}
                step={1}
                value={row.qty}
                onChange={(e) => onChange({ qty: e.target.value })}
                aria-label={t("orders.editor.qtyAria", { n })}
                className="text-right tabular-nums"
              />
            </Field>
            {showCost ? (
              <Field label={t("quotes.qt.estCost")}>
                <MoneyInput
                  name={`row_cost_${row.key}`}
                  suffix={costSymbol(currency)}
                  defaultValue={num(row.cost)}
                  onValueChange={(v) => onChange({ cost: v == null ? "" : String(v) })}
                  aria-label={t("quotes.qt.estCostAria", { n })}
                />
              </Field>
            ) : null}
            <Field label={t("quotes.qt.price")}>
              <MoneyInput
                name={`row_price_${row.key}`}
                defaultValue={num(row.price)}
                onValueChange={(v) => onChange({ price: v == null ? "" : String(v) })}
                aria-label={t("quotes.qt.priceAria", { n })}
              />
            </Field>
          </div>
          {suggested && (suggested.suggested != null || suggested.last != null) ? (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-muted">
              {suggested.suggested != null ? (
                <span className="inline-flex flex-wrap items-center gap-x-2">
                  {t("quotes.qt.suggested", { price: formatVND(suggested.suggested) })}
                  <button
                    type="button"
                    className="inline-flex min-h-11 items-center font-medium text-primary underline underline-offset-4 lg:min-h-0"
                    onClick={() => {
                      onChange({ price: String(suggested.suggested) });
                      setVersion((v) => v + 1);
                    }}
                  >
                    {t("quotes.qt.useSuggested")}
                  </button>
                </span>
              ) : null}
              {suggested.last != null ? <span>{t("quotes.qt.lastPrice", { price: formatVND(suggested.last) })}</span> : null}
            </div>
          ) : null}
          {suggested?.suggested != null && price != null && price < suggested.suggested ? (
            <p className="text-xs text-yamabuki-ink">{t("quotes.qt.belowSuggested")}</p>
          ) : null}
          <Input
            value={row.note}
            onChange={(e) => onChange({ note: e.target.value })}
            placeholder={t("orders.editor.notePlaceholder")}
            aria-label={t("orders.editor.noteAria", { n })}
          />
        </div>
        {canRemove ? (
          <button
            type="button"
            onClick={onRemove}
            aria-label={t("orders.editor.removeRow", { n })}
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-md text-ink-muted hover:bg-shu-soft hover:text-shu-ink"
          >
            <Trash2 aria-hidden="true" className="size-4" />
          </button>
        ) : null}
      </div>
    </li>
  );
}

export type QuotationFormValues = {
  id: string | null;
  customer: CustomerHit | null;
  ownerId: string | null;
  ownerName?: string | null;
  quoteDate: string;
  validUntil: string;
  channel: string;
  depositPct: number;
  note: string;
  rows: QuotationRow[];
};

/** Form tạo / sửa báo giá. Các mục gửi dạng JSON trong field `items`. */
export function QuotationForm({
  initial,
  owners,
  showCost,
  currency,
}: {
  initial: QuotationFormValues;
  owners: OwnerOption[];
  showCost: boolean;
  /** Tiền tệ nhập giá vốn dự kiến (cài đặt giá mua). */
  currency: CostCurrency;
}) {
  const t = useT();
  const router = useRouter();
  const [customerId, setCustomerId] = useState(initial.customer?.id ?? "");
  const [rows, setRows] = useState<Row[]>(() =>
    (initial.rows.length ? initial.rows : [EMPTY]).map((r, key) => ({ ...r, key })),
  );
  const next = useRef(Math.max(1, initial.rows.length));
  const { pending, result, onSubmit } = useServerForm(saveQuotationAction, (d) => router.push(`/quotes/${d.id}`));

  const items = rows
    .filter((r) => r.text.trim() || r.picked)
    .map((r) => ({
      requestedText: r.text.trim() || r.picked?.title || "",
      variantId: r.picked?.variantId ?? "",
      qty: r.qty,
      estUnitCostJpy: r.cost,
      unitPriceVnd: r.price,
      note: r.note,
    }));
  const total = items.reduce((s, i) => s + (num(i.unitPriceVnd) ?? 0) * (Number(i.qty) || 0), 0);

  return (
    <form onSubmit={onSubmit} className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start">
      <input type="hidden" name="quotationId" value={initial.id ?? ""} />
      <input type="hidden" name="items" value={JSON.stringify(items)} />
      <input type="hidden" name={COST_CURRENCY_FIELD} value={currency} />
      <Card>
        <CardHeader>
          <CardTitle>{t("quotes.qt.info")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <CustomerPicker
            initial={initial.customer}
            error={fieldError(result, "customerId")}
            onChange={(c) => setCustomerId(c?.id ?? "")}
          />
          <OwnerSelect
            owners={owners}
            defaultValue={initial.ownerId}
            currentName={initial.ownerName}
            error={fieldError(result, "ownerId")}
          />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            <Field label={t("quotes.qt.date")} required error={fieldError(result, "quoteDate")}>
              <Input name="quoteDate" type="date" defaultValue={initial.quoteDate} />
            </Field>
            <Field label={t("quotes.qt.validUntil")} hint={t("quotes.qt.validUntilHint")} error={fieldError(result, "validUntil")}>
              <Input name="validUntil" type="date" defaultValue={initial.validUntil} />
            </Field>
            <Field label={t("orders.create.channel")}>
              <Select name="channel" defaultValue={initial.channel}>
                {ORDER_CHANNEL_CODES.map((c) => (
                  <option key={c} value={c}>
                    {t(`enums.channel.${c}`)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t("orders.create.depositPct")} error={fieldError(result, "depositPct")}>
              <Input
                name="depositPct"
                type="number"
                inputMode="decimal"
                min={0}
                max={100}
                step="0.01"
                defaultValue={initial.depositPct}
                className="text-right tabular-nums"
              />
            </Field>
          </div>
          <Field label={t("common.note")} error={fieldError(result, "note")}>
            <Textarea name="note" rows={3} defaultValue={initial.note} />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("term.items")}</CardTitle>
          <p className="text-sm text-ink-muted">{t("quotes.qt.itemsHint")}</p>
        </CardHeader>
        <CardContent className="space-y-3">
          <ol className="space-y-3">
            {rows.map((r, i) => (
              <ItemRow
                key={r.key}
                row={r}
                index={i}
                customerId={customerId}
                showCost={showCost}
                currency={currency}
                canRemove={rows.length > 1}
                onChange={(patch) => setRows((rs) => rs.map((x) => (x.key === r.key ? { ...x, ...patch } : x)))}
                onRemove={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}
              />
            ))}
          </ol>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Button
              variant="outline"
              onClick={() => {
                const key = next.current++;
                setRows((rs) => [...rs, { ...EMPTY, key }]);
              }}
            >
              <Plus aria-hidden="true" />
              {t("orders.editor.addRow")}
            </Button>
            <p className="text-sm text-ink-muted">
              {t("quotes.qt.total")}: <span className="font-semibold text-ink tabular-nums">{formatVND(total)}</span>
            </p>
          </div>
        </CardContent>
      </Card>

      <div className="sticky bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-10 -mx-4 space-y-3 border-t border-line bg-paper/95 px-4 py-3 backdrop-blur sm:mx-0 lg:static lg:col-span-2 lg:mx-0 lg:border-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none">
        <FormMessage result={result} />
        <PendingButton pending={pending} pendingLabel={t("common.saving")} size="lg" className="w-full sm:w-auto">
          {initial.id ? t("quotes.qt.saveChanges") : t("quotes.qt.create")}
        </PendingButton>
      </div>
    </form>
  );
}
