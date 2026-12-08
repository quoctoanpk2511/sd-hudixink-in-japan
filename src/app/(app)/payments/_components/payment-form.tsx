"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { Input } from "@/components/ui/input";
import { MoneyInput } from "@/components/ui/money-input";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import { Textarea } from "@/components/ui/textarea";
import { formatDate, formatVND } from "@/lib/format";
import { cn } from "@/lib/utils";
import { PAYMENT_KINDS, PAYMENT_METHODS } from "@/lib/schemas/payment";
import { recordPaymentAction } from "../actions";
import {
  defaultAllocations,
  depositShortfall,
  KIND_LABEL,
  METHOD_LABEL,
  sumAllocations,
  validateAllocations,
  type AllocatableOrder,
  type PaymentKind,
} from "../payment-logic";

export type CustomerOption = { id: string; code: string; name: string };
export type OrderOption = AllocatableOrder & { customerId: string };

/** Giá trị mặc định cho <input type="datetime-local"> (giờ địa phương). */
function nowLocal(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function PaymentForm({
  customers,
  orders,
  initialCustomerId,
  initialOrderId,
}: {
  customers: CustomerOption[];
  orders: OrderOption[];
  initialCustomerId: string;
  initialOrderId: string;
}) {
  const router = useRouter();
  const [state, action] = useActionState(recordPaymentAction, null);

  const [customerId, setCustomerId] = useState(initialCustomerId);
  const [kind, setKind] = useState<PaymentKind>("payment");
  const [amount, setAmount] = useState<number | null>(null);
  const [preferredOrderId, setPreferredOrderId] = useState(initialOrderId);
  // null = tự động theo số tiền; có giá trị = người dùng đã sửa tay.
  const [manual, setManual] = useState<Record<string, number> | null>(null);
  const [paidAt] = useState(nowLocal);

  const customerOrders = useMemo(() => orders.filter((o) => o.customerId === customerId), [orders, customerId]);

  const autoSig = useMemo(
    () => JSON.stringify(defaultAllocations(amount ?? 0, customerOrders, kind, preferredOrderId || null)),
    [amount, customerOrders, kind, preferredOrderId],
  );

  const allocations = useMemo(() => {
    if (manual) {
      return customerOrders
        .map((o) => ({ salesOrderId: o.id, amountVnd: manual[o.id] ?? 0 }))
        .filter((a) => a.amountVnd > 0);
    }
    return defaultAllocations(amount ?? 0, customerOrders, kind, preferredOrderId || null);
  }, [manual, customerOrders, amount, kind, preferredOrderId]);

  const allocOf = (orderId: string) => allocations.find((a) => a.salesOrderId === orderId)?.amountVnd ?? 0;
  const allocated = sumAllocations(allocations);
  const unallocated = (amount ?? 0) - allocated;
  const allocError = validateAllocations(amount ?? 0, allocations);
  const fieldErrors = state && !state.ok ? (state.fieldErrors ?? {}) : {};

  useEffect(() => {
    if (state?.ok) {
      const t = setTimeout(() => router.push("/payments"), 900);
      return () => clearTimeout(t);
    }
  }, [state, router]);

  const [allocVersion, setAllocVersion] = useState(0);
  const resetAuto = () => {
    setManual(null);
    setAllocVersion((v) => v + 1);
  };

  return (
    <form action={action} className="space-y-6" noValidate>
      <Card>
        <CardHeader>
          <CardTitle>Thông tin thanh toán</CardTitle>
          <CardDescription>Chọn khách, loại và số tiền nhận được (luôn tính bằng VND).</CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Khách hàng" required error={fieldErrors.customerId} className="sm:col-span-2">
            <Select
              name="customerId"
              value={customerId}
              onChange={(e) => {
                setCustomerId(e.target.value);
                setPreferredOrderId("");
                resetAuto();
              }}
            >
              <option value="">— Chọn khách hàng —</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.code})
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Loại" required error={fieldErrors.kind}>
            <Select name="kind" value={kind} onChange={(e) => setKind(e.target.value as PaymentKind)}>
              {PAYMENT_KINDS.map((k) => (
                <option key={k} value={k}>
                  {KIND_LABEL[k]}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Phương thức" required error={fieldErrors.method}>
            <Select name="method" defaultValue="bank_transfer">
              {PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>
                  {METHOD_LABEL[m]}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Số tiền" required error={fieldErrors.amountVnd}>
            <MoneyInput name="amountVnd" placeholder="0" onValueChange={setAmount} />
          </Field>

          <Field label="Thời điểm nhận" required error={fieldErrors.paidAt}>
            <Input type="datetime-local" name="paidAt" defaultValue={paidAt} />
          </Field>

          <Field label="Mã tham chiếu" hint="Mã giao dịch ngân hàng / MoMo (nếu có)." error={fieldErrors.reference}>
            <Input name="reference" maxLength={200} autoComplete="off" />
          </Field>

          <Field label="Ghi chú" error={fieldErrors.note}>
            <Textarea name="note" rows={2} maxLength={1000} className="min-h-11" />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Phân bổ vào đơn hàng</CardTitle>
          <CardDescription>
            Chỉ hiện các đơn đang mở của khách. Tổng phân bổ không được vượt số tiền; phần chưa phân bổ vẫn được ghi
            nhận cho khách.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {!customerId ? (
            <p className="text-sm text-ink-muted">Chọn khách hàng để xem các đơn đang mở.</p>
          ) : customerOrders.length === 0 ? (
            <p className="text-sm text-ink-muted">Khách này chưa có đơn đang mở. Khoản tiền sẽ ghi nhận không phân bổ.</p>
          ) : (
            <ul className="space-y-3" aria-label="Đơn đang mở của khách">
              {customerOrders.map((o) => {
                const awaiting = depositShortfall(o);
                const isPreferred = preferredOrderId === o.id;
                return (
                  <li
                    key={o.id}
                    className={cn(
                      "rounded-md border p-3",
                      isPreferred ? "border-primary bg-primary-soft/40" : "border-line",
                    )}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                      <div className="min-w-0">
                        <p className="text-sm font-medium">
                          <Link href={`/orders/${o.id}`} className="underline-offset-2 hover:underline">
                            {o.soNumber}
                          </Link>
                          <span className="ml-2 text-xs font-normal text-ink-muted">{formatDate(o.orderDate)}</span>
                        </p>
                        <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs text-ink-muted tabular-nums">
                          <dt>Đã báo giá</dt>
                          <dd className="text-right text-ink">{formatVND(o.quotedTotalVnd)}</dd>
                          <dt>Cọc yêu cầu</dt>
                          <dd className="text-right text-ink">{formatVND(o.depositRequiredVnd)}</dd>
                          <dt>Đã nhận</dt>
                          <dd className="text-right text-ink">{formatVND(o.depositReceivedVnd)}</dd>
                        </dl>
                        {awaiting > 0 ? (
                          <p className="mt-1 text-xs font-medium text-yamabuki-ink">
                            Chờ cọc: còn thiếu {formatVND(awaiting)}
                          </p>
                        ) : null}
                      </div>
                      <div className="w-full sm:w-52">
                        <label htmlFor={`alloc-${o.id}`} className="sr-only">
                          Số tiền phân bổ cho {o.soNumber}
                        </label>
                        <MoneyInput
                          key={`${o.id}:${allocVersion}:${autoSig}`}
                          id={`alloc-${o.id}`}
                          name={`alloc_${o.id}`}
                          defaultValue={allocOf(o.id) || null}
                          placeholder="0"
                          onValueChange={(v) =>
                            setManual((prev) => {
                              const base =
                                prev ?? Object.fromEntries(allocations.map((a) => [a.salesOrderId, a.amountVnd]));
                              return { ...base, [o.id]: v ?? 0 };
                            })
                          }
                        />
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          <input type="hidden" name="allocations" value={JSON.stringify(allocations)} />

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3 text-sm">
            <p className="tabular-nums">
              Đã phân bổ <strong>{formatVND(allocated)}</strong> / {formatVND(amount ?? 0)}
              {unallocated > 0 ? (
                <span className="ml-2 text-ink-muted">(chưa phân bổ {formatVND(unallocated)})</span>
              ) : null}
            </p>
            {manual ? (
              <button
                type="button"
                onClick={resetAuto}
                className="inline-flex min-h-11 items-center px-2 text-sm font-medium text-primary underline-offset-2 hover:underline"
              >
                Tự phân bổ lại
              </button>
            ) : null}
          </div>

          {allocError ? <Alert variant="error">{allocError}</Alert> : null}
          {fieldErrors.allocations && !allocError ? <Alert variant="error">{fieldErrors.allocations}</Alert> : null}
        </CardContent>
      </Card>

      <FormMessage result={state} successFallback="Đã ghi nhận thanh toán." />

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Link href="/payments" className={buttonVariants({ variant: "outline" })}>
          Huỷ
        </Link>
        <SubmitButton pendingLabel="Đang ghi nhận…" disabled={Boolean(allocError) || state?.ok === true}>
          Ghi nhận thanh toán
        </SubmitButton>
      </div>
    </form>
  );
}
