"use client";

import { ArrowRightLeft, Search, UserRound, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Alert } from "@/components/ui/alert";
import { useT } from "@/i18n/client";
import { formatDate, formatVND } from "@/lib/format";
import { ActionDialog } from "../../orders/_components/action-dialog";
import { fieldError } from "../../orders/_components/use-server-form";
import type { OrderMoney } from "../_lib/deposit";
import type { CustomerHit } from "../../orders/_lib/types";
import {
  loadOpenOrdersAction,
  searchTransferCustomersAction,
  transferStockAction,
  type OpenOrderOption,
} from "../actions";

export type StockLine = {
  id: string;
  /** Dòng thuộc đợt đã đóng sổ: không chuyển được (RPC chặn). */
  locked?: boolean;
  name: string;
  qty: number;
  soNumber: string;
  customerId: string;
  customerName: string;
  /** Tiền khách đã trả còn nằm trên đơn cũ (null = không có hoặc không được xem). */
  money?: OrderMoney | null;
};

function CustomerSearch({
  excludeId,
  picked,
  onPick,
  error,
}: {
  excludeId: string;
  picked: CustomerHit | null;
  onPick: (c: CustomerHit | null) => void;
  error?: string;
}) {
  const t = useT();
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<CustomerHit[]>([]);
  const seq = useRef(0);
  const q = query.trim();
  const active = !picked && q.length >= 1;

  useEffect(() => {
    if (!active) return;
    const mine = ++seq.current;
    const timer = setTimeout(async () => {
      const r = await searchTransferCustomersAction(q);
      if (mine !== seq.current) return;
      setHits(r.ok ? r.data.filter((c) => c.id !== excludeId) : []);
    }, 300);
    return () => clearTimeout(timer);
  }, [q, active, excludeId]);

  if (picked) {
    return (
      <div className="flex min-h-11 items-center gap-3 rounded-md border border-line-strong bg-primary-soft px-3 py-1.5">
        <UserRound aria-hidden="true" className="size-4 shrink-0 text-primary" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium text-ink">{picked.name}</span>
          <span className="block truncate text-xs text-ink-muted">{[picked.code, picked.phone].filter(Boolean).join(" · ")}</span>
        </span>
        <button
          type="button"
          aria-label={t("stock.transfer.changeCustomer")}
          onClick={() => {
            onPick(null);
            setQuery("");
            setHits([]);
          }}
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-md text-ink-muted hover:bg-card hover:text-ink"
        >
          <X aria-hidden="true" className="size-4" />
        </button>
      </div>
    );
  }

  const visible = active ? hits : [];
  return (
    <div className="space-y-2">
      <div className="relative">
        <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted" />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("stock.transfer.customerPlaceholder")}
          aria-label={t("stock.transfer.customerSearch")}
          aria-invalid={error ? true : undefined}
          autoComplete="off"
          className="pl-9"
        />
      </div>
      {visible.length > 0 ? (
        <ul aria-label={t("stock.transfer.customerHits")} className="max-h-60 divide-y divide-line overflow-y-auto rounded-md border border-line-strong bg-card shadow-card">
          {visible.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => onPick(c)}
                className="flex min-h-11 w-full flex-col items-start px-3 py-2 text-left hover:bg-surface focus-visible:bg-surface"
              >
                <span className="text-sm font-medium text-ink">{c.name}</span>
                <span className="text-xs text-ink-muted">{[c.code, c.phone].filter(Boolean).join(" · ")}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/** Nút "Chuyển cho khách khác" + hộp thoại chọn số lượng, khách nhận và đơn đích. */
export function TransferButton({ line, defaultOpen = false }: { line: StockLine; defaultOpen?: boolean }) {
  const t = useT();
  if (line.locked) return <span className="text-xs text-ink-muted">{t("stock.transfer.locked")}</span>;
  return <TransferDialogButton line={line} defaultOpen={defaultOpen} />;
}

function TransferDialogButton({ line, defaultOpen }: { line: StockLine; defaultOpen: boolean }) {
  const t = useT();
  const router = useRouter();
  const [open, setOpen] = useState(defaultOpen);
  const [customer, setCustomer] = useState<CustomerHit | null>(null);
  const [orders, setOrders] = useState<OpenOrderOption[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);

  const pickCustomer = async (c: CustomerHit | null) => {
    setCustomer(c);
    setOrders([]);
    if (!c) return;
    setOrdersLoading(true);
    const r = await loadOpenOrdersAction(c.id);
    setOrders(r.ok ? r.data : []);
    setOrdersLoading(false);
  };

  const close = () => {
    setOpen(false);
    setCustomer(null);
    setOrders([]);
  };

  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        <ArrowRightLeft aria-hidden="true" />
        {t("stock.transfer.button")}
      </Button>
      <ActionDialog
        open={open}
        onClose={close}
        title={t("stock.transfer.title")}
        description={t("stock.transfer.description", { name: line.name, so: line.soNumber, customer: line.customerName })}
        action={transferStockAction}
        onSuccess={(d) => router.push(d.orderId ? `/stock?moved=${encodeURIComponent(d.orderId)}&so=${encodeURIComponent(d.soNumber)}` : "/stock?moved=1")}
        submitLabel={t("stock.transfer.submit")}
        pendingLabel={t("stock.transfer.pending")}
      >
        {(result) => (
          <>
            <input type="hidden" name="itemId" value={line.id} />
            <input type="hidden" name="maxQty" value={line.qty} />
            <input type="hidden" name="sourceCustomerId" value={line.customerId} />
            {/* Chưa tải xong đơn đang mở thì chưa gửi khách: tránh vô tình tạo đơn mới. */}
            <input type="hidden" name="customerId" value={customer && !ordersLoading ? customer.id : ""} />
            {line.money ? (
              <Alert
                variant="warning"
                title={t("stock.transfer.depositTitle", { so: line.soNumber, amount: formatVND(line.money.heldVnd) })}
              >
                {t(line.money.lastItem ? "stock.transfer.depositLast" : "stock.transfer.depositMore", { customer: line.customerName })}
              </Alert>
            ) : null}
            <Field label={t("stock.transfer.qty")} required hint={t("stock.transfer.qtyHint", { n: line.qty })} error={fieldError(result, "qty")}>
              <Input
                name="qty"
                type="number"
                inputMode="numeric"
                min={1}
                max={line.qty}
                step={1}
                defaultValue={line.qty}
                className="text-right tabular-nums"
              />
            </Field>
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-medium text-ink">
                {t("stock.transfer.customer")}
                <span aria-hidden="true" className="ml-0.5 text-shu">
                  *
                </span>
              </span>
              <CustomerSearch excludeId={line.customerId} picked={customer} onPick={pickCustomer} error={fieldError(result, "customerId")} />
              {fieldError(result, "customerId") ? (
                <p role="alert" className="text-xs font-medium text-shu-ink">
                  {fieldError(result, "customerId")}
                </p>
              ) : null}
            </div>
            {customer ? (
              <Field
                label={t("stock.transfer.order")}
                hint={ordersLoading ? t("stock.transfer.ordersLoading") : orders.length === 0 ? t("stock.transfer.noOpenOrder") : undefined}
                error={fieldError(result, "targetOrderId")}
              >
                <Select name="targetOrderId" defaultValue={orders[0]?.id ?? ""} key={`${customer.id}-${orders.length}`}>
                  {orders.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.soNumber} · {formatDate(o.orderDate)}
                    </option>
                  ))}
                  <option value="">{t("stock.transfer.newOrder")}</option>
                </Select>
              </Field>
            ) : null}
            <Field label={t("common.note")} error={fieldError(result, "note")}>
              <Textarea name="note" rows={2} placeholder={t("stock.transfer.notePlaceholder")} />
            </Field>
          </>
        )}
      </ActionDialog>
    </>
  );
}
