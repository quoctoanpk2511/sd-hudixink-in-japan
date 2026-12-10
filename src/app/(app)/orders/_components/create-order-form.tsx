"use client";

import { Search, UserRound, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useT } from "@/i18n/client";
import { OwnerSelect } from "@/components/data/owner-select";
import type { OwnerOption } from "@/lib/owners";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { ORDER_CHANNEL_CODES } from "../_lib/order-logic";
import { createOrderAction, loadAddressesAction, searchCustomersAction } from "../actions";
import type { AddressOption, CustomerHit } from "../_lib/types";
import { OrderItemsEditor } from "./items-editor";
import { PendingButton } from "./pending-button";
import { fieldError, useServerForm } from "./use-server-form";

/** Tìm và chọn khách (gửi field `customerId`). Truyền `addresses` thì có thêm ô chọn địa chỉ giao hàng. */
export function CustomerPicker({
  error,
  onChange,
  initial = null,
  addresses,
  addressesLoading,
}: {
  error?: string;
  onChange: (c: CustomerHit | null) => void;
  initial?: CustomerHit | null;
  addresses?: AddressOption[];
  addressesLoading?: boolean;
}) {
  const t = useT();
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<CustomerHit[]>([]);
  const [picked, setPicked] = useState<CustomerHit | null>(initial);
  const [searched, setSearched] = useState(false);
  const seq = useRef(0);
  const q = query.trim();
  const active = !picked && q.length >= 1;

  useEffect(() => {
    if (!active) return;
    const mine = ++seq.current;
    const timer = setTimeout(async () => {
      const r = await searchCustomersAction(q);
      if (mine !== seq.current) return;
      setHits(r.ok ? r.data : []);
      setSearched(true);
    }, 300);
    return () => clearTimeout(timer);
  }, [q, active]);

  const visible = active ? hits : [];

  return (
    <div className="space-y-3">
      <input type="hidden" name="customerId" value={picked?.id ?? ""} />
      {picked ? (
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-ink">{t("orders.customer.label")}</span>
          <div className="flex min-h-11 items-center gap-3 rounded-md border border-line-strong bg-primary-soft px-3 py-1.5">
            <UserRound aria-hidden="true" className="size-4 shrink-0 text-primary" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium text-ink">{picked.name}</span>
              <span className="block truncate text-xs text-ink-muted">
                {[picked.code, picked.phone].filter(Boolean).join(" · ")}
              </span>
            </span>
            <button
              type="button"
              aria-label={t("orders.customer.change")}
              onClick={() => {
                setPicked(null);
                setQuery("");
                setHits([]);
                setSearched(false);
                onChange(null);
              }}
              className="inline-flex size-11 shrink-0 items-center justify-center rounded-md text-ink-muted hover:bg-card hover:text-ink"
            >
              <X aria-hidden="true" className="size-4" />
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="customer-search" className="text-sm font-medium text-ink">
              {t("orders.customer.label")}
              <span aria-hidden="true" className="ml-0.5 text-shu">
                *
              </span>
            </label>
            <div className="relative">
              <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted" />
              <Input
                id="customer-search"
                aria-invalid={error ? true : undefined}
                aria-describedby="customer-search-hint"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setSearched(false);
                }}
                placeholder={t("orders.customer.searchPlaceholder")}
                autoComplete="off"
                className="pl-9"
              />
            </div>
            <p id="customer-search-hint" className="text-xs text-ink-muted">
              {t("orders.customer.searchHint")}
            </p>
            {error ? (
              <p role="alert" className="text-xs font-medium text-shu-ink">
                {error}
              </p>
            ) : null}
          </div>
          {visible.length > 0 ? (
            <ul aria-label={t("orders.customer.results")} className="divide-y divide-line overflow-hidden rounded-md border border-line-strong bg-card">
              {visible.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setPicked(c);
                      setHits([]);
                      onChange(c);
                    }}
                    className="flex min-h-11 w-full flex-col items-start justify-center px-3 py-2 text-left hover:bg-surface focus-visible:bg-surface"
                  >
                    <span className="text-sm font-medium text-ink">{c.name}</span>
                    <span className="text-xs text-ink-muted">{[c.code, c.phone].filter(Boolean).join(" · ")}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : active && searched ? (
            <p className="text-xs text-ink-muted">{t("orders.customer.noResults")}</p>
          ) : null}
        </div>
      )}
      {picked && addresses ? (
        <Field
          label={t("orders.customer.shipTo")}
          hint={addressesLoading ? t("orders.customer.loadingAddresses") : addresses.length === 0 ? t("orders.customer.noAddresses") : undefined}
        >
          <Select name="addressId" key={picked.id + addresses.length} defaultValue={addresses.find((a) => a.isDefault)?.id ?? ""}>
            <option value="">{t("orders.customer.noAddressOption")}</option>
            {addresses.map((a) => (
              <option key={a.id} value={a.id}>
                {a.label}: {a.address}
              </option>
            ))}
          </Select>
        </Field>
      ) : null}
    </div>
  );
}

export function CreateOrderForm({
  today,
  defaultDepositPct,
  owners,
  currentUserId,
}: {
  today: string;
  defaultDepositPct: number;
  owners: OwnerOption[];
  currentUserId: string;
}) {
  const t = useT();
  const router = useRouter();
  const [addresses, setAddresses] = useState<AddressOption[]>([]);
  const [addrLoading, setAddrLoading] = useState(false);
  const { pending, result, onSubmit } = useServerForm(createOrderAction, (d) => router.push(`/orders/${d.id}`));

  async function onCustomer(c: CustomerHit | null) {
    setAddresses([]);
    if (!c) return;
    setAddrLoading(true);
    const r = await loadAddressesAction(c.id);
    setAddresses(r.ok ? r.data : []);
    setAddrLoading(false);
  }

  return (
    <form onSubmit={onSubmit} className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start">
      <Card>
        <CardHeader>
          <CardTitle>{t("orders.create.info")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <CustomerPicker
            error={fieldError(result, "customerId")}
            onChange={onCustomer}
            addresses={addresses}
            addressesLoading={addrLoading}
          />
          <OwnerSelect
            owners={owners}
            defaultValue={currentUserId}
            hint={t("orders.create.ownerHint")}
            error={fieldError(result, "ownerId")}
          />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            <Field label={t("orders.create.orderDate")} required error={fieldError(result, "orderDate")}>
              <Input name="orderDate" type="date" defaultValue={today} />
            </Field>
            <Field label={t("orders.create.channel")}>
              <Select name="channel" defaultValue="zalo">
                {ORDER_CHANNEL_CODES.map((c) => (
                  <option key={c} value={c}>
                    {t(`enums.channel.${c}`)}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Field
            label={t("orders.create.depositPct")}
            hint={t("orders.create.depositHint")}
            error={fieldError(result, "depositPct")}
          >
            <Input name="depositPct" type="number" inputMode="decimal" min={0} max={100} step="0.01" defaultValue={defaultDepositPct} className="text-right tabular-nums" />
          </Field>
          <Field label={t("common.note")} error={fieldError(result, "note")}>
            <Textarea name="note" rows={3} placeholder={t("orders.create.notePlaceholder")} />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("term.items")}</CardTitle>
          <p className="text-sm text-ink-muted">
            {t("orders.create.itemsHint")}
          </p>
        </CardHeader>
        <CardContent>
          <OrderItemsEditor />
        </CardContent>
      </Card>

      <div className="sticky bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-10 -mx-4 space-y-3 border-t border-line bg-paper/95 px-4 py-3 backdrop-blur sm:mx-0 lg:static lg:col-span-2 lg:mx-0 lg:border-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none">
        <FormMessage result={result} />
        <PendingButton pending={pending} pendingLabel={t("orders.create.submitting")} size="lg" className="w-full sm:w-auto">
          {t("orders.create.submit")}
        </PendingButton>
      </div>
    </form>
  );
}
