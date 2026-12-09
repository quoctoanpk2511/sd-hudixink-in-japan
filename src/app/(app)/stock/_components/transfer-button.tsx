"use client";

import { ArrowRightLeft, Search, UserRound, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { formatDate } from "@/lib/format";
import { ActionDialog } from "../../orders/_components/action-dialog";
import { fieldError } from "../../orders/_components/use-server-form";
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
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<CustomerHit[]>([]);
  const seq = useRef(0);
  const q = query.trim();
  const active = !picked && q.length >= 1;

  useEffect(() => {
    if (!active) return;
    const mine = ++seq.current;
    const t = setTimeout(async () => {
      const r = await searchTransferCustomersAction(q);
      if (mine !== seq.current) return;
      setHits(r.ok ? r.data.filter((c) => c.id !== excludeId) : []);
    }, 300);
    return () => clearTimeout(t);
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
          aria-label="Đổi khách nhận"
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
          placeholder="Tìm khách theo tên hoặc mã…"
          aria-label="Tìm khách nhận"
          aria-invalid={error ? true : undefined}
          autoComplete="off"
          className="pl-9"
        />
      </div>
      {visible.length > 0 ? (
        <ul aria-label="Khách gợi ý" className="max-h-60 divide-y divide-line overflow-y-auto rounded-md border border-line-strong bg-card shadow-card">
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
  if (line.locked) return <span className="text-xs text-ink-muted">Đợt đã đóng sổ</span>;
  return <TransferDialogButton line={line} defaultOpen={defaultOpen} />;
}

function TransferDialogButton({ line, defaultOpen }: { line: StockLine; defaultOpen: boolean }) {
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
        Chuyển cho khách khác
      </Button>
      <ActionDialog
        open={open}
        onClose={close}
        title="Chuyển hàng tồn cho khách khác"
        description={`${line.name} · ${line.soNumber} (${line.customerName} đã từ chối). Giá vốn giữ nguyên; dòng mới vào "Chờ báo giá".`}
        action={transferStockAction}
        onSuccess={(d) => router.push(d.orderId ? `/stock?moved=${encodeURIComponent(d.orderId)}&so=${encodeURIComponent(d.soNumber)}` : "/stock?moved=1")}
        submitLabel="Chuyển hàng"
        pendingLabel="Đang chuyển…"
      >
        {(result) => (
          <>
            <input type="hidden" name="itemId" value={line.id} />
            <input type="hidden" name="maxQty" value={line.qty} />
            <input type="hidden" name="sourceCustomerId" value={line.customerId} />
            {/* Chưa tải xong đơn đang mở thì chưa gửi khách: tránh vô tình tạo đơn mới. */}
            <input type="hidden" name="customerId" value={customer && !ordersLoading ? customer.id : ""} />
            <Field label="Số lượng chuyển" required hint={`Đang tồn ${line.qty}. Phần còn lại vẫn là hàng tồn.`} error={fieldError(result, "qty")}>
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
                Khách nhận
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
                label="Đưa vào đơn"
                hint={ordersLoading ? "Đang tải đơn đang mở…" : orders.length === 0 ? "Khách chưa có đơn đang mở: sẽ tạo đơn mới." : undefined}
                error={fieldError(result, "targetOrderId")}
              >
                <Select name="targetOrderId" defaultValue={orders[0]?.id ?? ""} key={`${customer.id}-${orders.length}`}>
                  {orders.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.soNumber} · {formatDate(o.orderDate)}
                    </option>
                  ))}
                  <option value="">Tạo đơn mới cho khách này</option>
                </Select>
              </Field>
            ) : null}
            <Field label="Ghi chú" error={fieldError(result, "note")}>
              <Textarea name="note" rows={2} placeholder="Ví dụ: khách quen lấy giá cũ" />
            </Field>
          </>
        )}
      </ActionDialog>
    </>
  );
}
