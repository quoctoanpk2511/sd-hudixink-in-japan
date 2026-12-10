"use client";

import Link from "next/link";
import { useActionState, useState, type ReactNode } from "react";
import { AlertTriangle } from "lucide-react";
import { useT } from "@/i18n/client";
import { CopyButton } from "@/components/data/copy-button";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { MoneyInput } from "@/components/ui/money-input";
import { SubmitButton } from "@/components/ui/submit-button";
import { formatVND } from "@/lib/format";
import { quoteItemsAction } from "../actions";
import { isBelowFloor, priceFloor, type CustomerGroup } from "../_lib/quote-logic";
import type { QueueLine } from "../_lib/types";

type Prices = Record<string, number | null>;

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-ink-muted">{label}</dt>
      <dd className="text-sm tabular-nums text-ink">
        {value}
        {hint ? <span className="ml-1 text-xs text-ink-muted">{hint}</span> : null}
      </dd>
    </div>
  );
}

function QueueLineRow({
  line,
  selected,
  onSelect,
  price,
  onPrice,
  pending,
  canQuote,
}: {
  line: QueueLine;
  selected: boolean;
  onSelect: (on: boolean) => void;
  price: number | null;
  onPrice: (v: number | null) => void;
  pending: boolean;
  canQuote: boolean;
}) {
  const t = useT();
  const floor = priceFloor(line);
  const below = isBelowFloor(price, floor);
  const warnId = `warn-${line.id}`;

  return (
    <li className="grid gap-3 px-4 py-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1.6fr)_14rem_auto] lg:items-start">
      <div className="flex min-w-0 items-start gap-1">
        {canQuote ? (
          <Checkbox
            name="ids"
            value={line.id}
            checked={selected}
            onChange={(e) => onSelect(e.currentTarget.checked)}
            aria-label={t("quotes.queue.select", { name: line.name })}
            className="-ml-1 shrink-0"
          />
        ) : null}
        <div className="min-w-0 pt-2.5">
          <p className="font-medium text-ink">
            {line.name} <span className="font-normal text-ink-muted">× {line.qty}</span>
          </p>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {line.rejected ? (
              <Badge variant="shu">
                {line.previousPrice != null
                  ? t("quotes.queue.rejectedAt", { price: formatVND(line.previousPrice) })
                  : t("quotes.queue.rejected")}
              </Badge>
            ) : null}
            {line.daysSincePurchase != null ? (
              <Badge variant="neutral">{t("quotes.queue.purchasedDaysAgo", { n: line.daysSincePurchase })}</Badge>
            ) : null}
          </div>
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4">
        <Stat label={t("quotes.queue.unitCost")} value={formatVND(line.unitCostVnd)} />
        <Stat label={t("quotes.queue.estShipping")} value={formatVND(line.estShipping)} />
        <Stat label={t("quotes.queue.estPacking")} value={formatVND(line.estPacking)} />
        <Stat label={t("quotes.queue.suggested")} value={formatVND(line.suggested)} />
      </dl>

      <div className="space-y-1.5">
        <label htmlFor={`price-${line.id}`} className="text-xs text-ink-muted">
          {t("quotes.queue.price")}
        </label>
        {canQuote ? (
          <MoneyInput
            id={`price-${line.id}`}
            name={`price:${line.id}`}
            defaultValue={price}
            onValueChange={onPrice}
            aria-invalid={below || undefined}
            aria-describedby={below ? warnId : undefined}
          />
        ) : (
          <p className="text-sm tabular-nums">{formatVND(price)}</p>
        )}
        {below ? (
          <p id={warnId} className="flex items-start gap-1.5 text-xs font-medium text-yamabuki-ink">
            <AlertTriangle aria-hidden="true" className="mt-px size-3.5 shrink-0" />
            {t("quotes.queue.belowFloor", { floor: formatVND(floor) })}
          </p>
        ) : null}
      </div>

      {canQuote ? (
        <div className="lg:pt-5">
          <Button
            type="submit"
            name="intent"
            value={`line:${line.id}`}
            variant="outline"
            disabled={pending || price == null}
            aria-label={t("quotes.queue.quoteOneAria", { name: line.name })}
            className="max-lg:w-full"
          >
            {t("quotes.queue.quoteOne")}
          </Button>
        </div>
      ) : null}
    </li>
  );
}

function QueueOrderForm({
  soNumber,
  lines,
  action,
  pending,
  canQuote,
}: {
  soNumber: string;
  lines: QueueLine[];
  action: (fd: FormData) => void;
  pending: boolean;
  canQuote: boolean;
}) {
  const t = useT();
  const [prices, setPrices] = useState<Prices>(() =>
    Object.fromEntries(lines.map((l) => [l.id, l.suggested ?? l.previousPrice])),
  );
  const [selected, setSelected] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(lines.map((l) => [l.id, true])),
  );
  const chosen = lines.filter((l) => selected[l.id] !== false);
  const missingPrice = chosen.some((l) => prices[l.id] == null);
  const total = chosen.reduce((s, l) => s + l.qty * (prices[l.id] ?? 0), 0);
  const lowCount = chosen.filter((l) => isBelowFloor(prices[l.id], priceFloor(l))).length;

  return (
    <form
      action={action}
      onKeyDown={(e) => {
        // Enter trong ô giá sẽ kích hoạt nút gửi đầu tiên (báo giá một dòng): chặn để tránh báo nhầm.
        if (e.key === "Enter" && e.target instanceof HTMLInputElement && e.target.type === "text") e.preventDefault();
      }}
      className="overflow-hidden rounded-lg border border-line bg-card shadow-card">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface/60 px-4 py-3">
        <h3 className="font-serif text-base font-semibold text-ink">
          <span className="tabular-nums">{t("quotes.order", { so: soNumber })}</span>
        </h3>
        <p className="text-xs text-ink-muted">{t("quotes.queue.linesWaiting", { n: lines.length })}</p>
      </header>
      <ul className="divide-y divide-line">
        {lines.map((l) => (
          <QueueLineRow
            key={l.id}
            line={l}
            selected={selected[l.id] !== false}
            onSelect={(on) => setSelected((s) => ({ ...s, [l.id]: on }))}
            price={prices[l.id] ?? null}
            onPrice={(v) => setPrices((p) => ({ ...p, [l.id]: v }))}
            pending={pending}
            canQuote={canQuote}
          />
        ))}
      </ul>
      {canQuote ? (
        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3">
          <div className="text-sm">
            <p>
              {t("ui.selectedCount", { n: chosen.length })}:{" "}
              <strong className="tabular-nums text-ink">{formatVND(total)}</strong>
            </p>
            {lowCount > 0 ? (
              <p className="text-xs font-medium text-yamabuki-ink">{t("quotes.queue.belowFloorCount", { n: lowCount })}</p>
            ) : null}
          </div>
          <SubmitButton
            name="intent"
            value="all"
            disabled={chosen.length === 0 || missingPrice || pending}
            pendingLabel={t("quotes.queue.quoting")}
            className="max-sm:w-full"
          >
            {t("quotes.queue.quoteAll", { n: chosen.length })}
          </SubmitButton>
        </footer>
      ) : null}
    </form>
  );
}

export function QuoteQueueBoard({
  groups,
  canQuote,
  empty,
}: {
  groups: CustomerGroup<QueueLine>[];
  canQuote: boolean;
  /** Hiện khi hết dòng; board vẫn mount để giữ thông báo / nội dung báo giá vừa tạo. */
  empty?: ReactNode;
}) {
  const t = useT();
  const [state, action, pending] = useActionState(quoteItemsAction, null);

  return (
    <div className="space-y-8">
      {state ? (
        state.ok ? (
          <Alert variant="success" title={state.message ?? t("quotes.action.quoted")}>
            {state.data.text ? (
              <div className="mt-2 space-y-3">
                <p className="rounded-md border border-matcha/30 bg-card/70 p-3 text-ink whitespace-pre-wrap">
                  {state.data.text}
                </p>
                <div className="flex flex-wrap items-center gap-3">
                  <CopyButton text={state.data.text} label={t("quotes.copy")} />
                  <Link href="/quotes?tab=waiting" className="text-sm font-medium text-primary underline-offset-4 hover:underline">
                    {t("quotes.queue.seeWaiting")}
                  </Link>
                </div>
              </div>
            ) : null}
          </Alert>
        ) : (
          <Alert variant="error">{state.error}</Alert>
        )
      ) : null}

      {groups.length === 0 ? empty : null}
      {groups.map((c) => (
        <section key={c.customerId} aria-labelledby={`cust-${c.customerId}`} className="space-y-3">
          <h2 id={`cust-${c.customerId}`} className="font-serif text-lg font-semibold text-ink">
            {c.customerName}
          </h2>
          {c.orders.map((o) => (
            <QueueOrderForm
              key={o.salesOrderId}
              soNumber={o.soNumber}
              lines={o.lines}
              action={action}
              pending={pending}
              canQuote={canQuote}
            />
          ))}
        </section>
      ))}
    </div>
  );
}
