"use client";

import { useActionState, useState, type ReactNode } from "react";
import { Check, X } from "lucide-react";
import { CopyButton } from "@/components/data/copy-button";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { formatVND } from "@/lib/format";
import { respondQuoteAction } from "../actions";
import type { WaitingCustomer, WaitingOrder } from "../_lib/types";

function WaitLabel({ days, overdue }: { days: number; overdue: boolean }) {
  const text = days <= 0 ? "Báo hôm nay" : `Đã chờ ${days} ngày`;
  return overdue ? <Badge variant="shu">{text} · quá hạn nhắc</Badge> : <Badge variant="neutral">{text}</Badge>;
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
  const [selected, setSelected] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(order.lines.map((l) => [l.id, true])),
  );
  const chosen = order.lines.filter((l) => selected[l.id] !== false);
  const total = chosen.reduce((s, l) => s + l.qty * (l.unitPrice ?? 0), 0);
  const noteId = `note-${order.salesOrderId}`;
  const anyOverdue = order.lines.some((l) => l.isOverdue);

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
          Đơn <span className="tabular-nums">{order.soNumber}</span>
          {anyOverdue ? <Badge variant="shu">Cần nhắc khách</Badge> : null}
        </h3>
        {order.messageText ? (
          <CopyButton text={order.messageText} label="Sao chép báo giá" size="sm" />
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
                aria-label={`Chọn ${l.name}`}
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
                  {l.qty > 1 ? <span className="text-ink-muted"> / đv</span> : null}
                </span>
                <WaitLabel days={l.daysWaiting} overdue={l.isOverdue} />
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
                  aria-label={`Khách đồng ý ${l.name}`}
                  className="max-sm:flex-1"
                >
                  <Check aria-hidden="true" /> Đồng ý
                </Button>
                <Button
                  type="submit"
                  name="intent"
                  value={`reject:${l.id}`}
                  variant="outline"
                  size="sm"
                  disabled={pending}
                  aria-label={`Khách từ chối ${l.name}`}
                  className="max-sm:flex-1"
                >
                  <X aria-hidden="true" /> Từ chối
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
              Ghi chú phản hồi
            </label>
            <Input id={noteId} name="note" maxLength={1000} placeholder="Ví dụ: khách OK qua Zalo" />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm">
              Đã chọn {chosen.length} dòng: <strong className="tabular-nums">{formatVND(total)}</strong>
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
                Từ chối cả đơn
              </Button>
              <Button
                type="submit"
                name="intent"
                value="accept"
                disabled={pending || chosen.length === 0}
                className="max-sm:flex-1"
              >
                Khách đồng ý cả đơn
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
  const [state, action, pending] = useActionState(respondQuoteAction, null);

  return (
    <div className="space-y-8">
      {state ? (
        state.ok ? (
          <Alert variant="success">{state.message ?? "Đã ghi nhận."}</Alert>
        ) : (
          <Alert variant="error">{state.error}</Alert>
        )
      ) : null}
      {!canRespond ? (
        <Alert variant="info">Bạn chỉ có quyền xem; ghi nhận phản hồi của khách cần quyền quote.accept.</Alert>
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
