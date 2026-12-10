"use client";

import { useActionState, useState, type ReactNode } from "react";
import { Check, X } from "lucide-react";
import { useT } from "@/i18n/client";
import { CopyButton } from "@/components/data/copy-button";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { formatVND } from "@/lib/format";
import { respondQuoteAction } from "../actions";
import type { WaitingCustomer, WaitingOrder } from "../_lib/types";

function WaitLabel({ days }: { days: number }) {
  const t = useT();
  return <Badge variant="neutral">{days <= 0 ? t("quotes.waiting.quotedToday") : t("quotes.waiting.quotedDaysAgo", { n: days })}</Badge>;
}

function WaitingOrderForm({
  order,
  action,
  pending,
  canRespond,
}: {
  order: WaitingOrder;
  action: (fd: FormData) => void;
  pending: boolean;
  canRespond: boolean;
}) {
  const t = useT();
  const [selected, setSelected] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(order.lines.map((l) => [l.id, true])),
  );
  const chosen = order.lines.filter((l) => selected[l.id] !== false);
  // Giá bị ẩn (thiếu finance.view_price) thì không cộng thành 0 mà hiện "—".
  const total = chosen.some((l) => l.unitPrice == null)
    ? null
    : chosen.reduce((s, l) => s + l.qty * (l.unitPrice ?? 0), 0);
  const noteId = `note-${order.salesOrderId}`;
  const maxDays = Math.max(...order.lines.map((l) => l.daysWaiting));

  return (
    <form
      action={action}
      onKeyDown={(e) => {
        // Enter trong ô ghi chú không được tự gửi "đồng ý" cho dòng đầu tiên.
        if (e.key === "Enter" && e.target instanceof HTMLInputElement && e.target.type === "text") e.preventDefault();
      }}
      className="overflow-hidden rounded-lg border border-line bg-card shadow-card"
    >
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface/60 px-4 py-3">
        <h3 className="flex flex-wrap items-center gap-2 font-serif text-base font-semibold text-ink">
          <span className="tabular-nums">{t("quotes.order", { so: order.soNumber })}</span>
          <WaitLabel days={maxDays} />
        </h3>
        {order.messageText ? (
          <CopyButton text={order.messageText} label={t("quotes.copy")} size="sm" />
        ) : null}
      </header>

      <ul className="divide-y divide-line">
        {order.lines.map((l) => (
          <li key={l.id} className="flex flex-wrap items-start gap-x-3 gap-y-2 px-4 py-3">
            {canRespond ? (
              <Checkbox
                name="ids"
                value={l.id}
                checked={selected[l.id] !== false}
                onChange={(e) => {
                  const on = e.currentTarget.checked;
                  setSelected((s) => ({ ...s, [l.id]: on }));
                }}
                aria-label={t("quotes.queue.select", { name: l.name })}
                className="-ml-1 shrink-0"
              />
            ) : null}
            <div className="min-w-0 flex-1 basis-48 pt-2.5">
              <p className="font-medium text-ink">
                {l.name} <span className="font-normal text-ink-muted">× {l.qty}</span>
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-sm">
                <span className="tabular-nums">
                  {formatVND(l.unitPrice)}
                  {l.qty > 1 ? <span className="text-ink-muted"> {t("quotes.perUnit")}</span> : null}
                </span>
                <WaitLabel days={l.daysWaiting} />
              </div>
            </div>
            {canRespond ? (
              <div className="flex gap-2 max-sm:w-full">
                <Button
                  type="submit"
                  name="intent"
                  value={`accept:${l.id}`}
                  variant="outline"
                  size="sm"
                  disabled={pending}
                  aria-label={t("quotes.waiting.acceptAria", { name: l.name })}
                  className="max-sm:flex-1"
                >
                  <Check aria-hidden="true" /> {t("quotes.waiting.accept")}
                </Button>
                <Button
                  type="submit"
                  name="intent"
                  value={`reject:${l.id}`}
                  variant="outline"
                  size="sm"
                  disabled={pending}
                  aria-label={t("quotes.waiting.rejectAria", { name: l.name })}
                  className="max-sm:flex-1"
                >
                  <X aria-hidden="true" /> {t("quotes.waiting.reject")}
                </Button>
              </div>
            ) : null}
          </li>
        ))}
      </ul>

      {canRespond ? (
        <footer className="space-y-3 border-t border-line px-4 py-3">
          <div className="flex flex-col gap-1.5">
            <label htmlFor={noteId} className="text-sm font-medium text-ink">
              {t("quotes.waiting.noteLabel")}
            </label>
            <Input id={noteId} name="note" maxLength={1000} placeholder={t("quotes.waiting.notePlaceholder")} />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm">
              {t("ui.selectedCount", { n: chosen.length })}: <strong className="tabular-nums">{formatVND(total)}</strong>
            </p>
            <div className="flex gap-2 max-sm:w-full">
              <Button
                type="submit"
                name="intent"
                value="reject"
                variant="outline"
                disabled={pending || chosen.length === 0}
                className="max-sm:flex-1"
              >
                {t("quotes.waiting.rejectAll")}
              </Button>
              <Button
                type="submit"
                name="intent"
                value="accept"
                disabled={pending || chosen.length === 0}
                className="max-sm:flex-1"
              >
                {t("quotes.waiting.acceptAll")}
              </Button>
            </div>
          </div>
        </footer>
      ) : null}
    </form>
  );
}

export function QuoteWaitingBoard({
  customers,
  canRespond,
  empty,
}: {
  customers: WaitingCustomer[];
  canRespond: boolean;
  /** Hiện khi hết dòng; board vẫn mount để giữ thông báo vừa ghi nhận. */
  empty?: ReactNode;
}) {
  const t = useT();
  const [state, action, pending] = useActionState(respondQuoteAction, null);

  return (
    <div className="space-y-8">
      {state ? (
        state.ok ? (
          <Alert variant="success">{state.message ?? t("quotes.waiting.recorded")}</Alert>
        ) : (
          <Alert variant="error">{state.error}</Alert>
        )
      ) : null}
      {!canRespond ? (
        <Alert variant="info">{t("quotes.waiting.viewOnly")}</Alert>
      ) : null}

      {customers.length === 0 ? empty : null}
      {customers.map((c) => (
        <section key={c.customerId} aria-labelledby={`wcust-${c.customerId}`} className="space-y-3">
          <h2 id={`wcust-${c.customerId}`} className="font-serif text-lg font-semibold text-ink">
            {c.customerName}
          </h2>
          {c.orders.map((o) => (
            <WaitingOrderForm key={o.salesOrderId} order={o} action={action} pending={pending} canRespond={canRespond} />
          ))}
        </section>
      ))}
    </div>
  );
}
