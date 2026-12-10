"use client";

import { useT } from "@/i18n/client";
import { StatusBadge } from "@/components/ui/status-badge";
import { ITEM_STATUS_TONE, PRICE_STATUSES, isItemStatus, type PriceStatusCode } from "@/lib/order-status";
import { ORDER_STATUSES, ORDER_STATUS_TONE } from "../_lib/order-logic";

export function ItemStatusBadge({ status }: { status: string }) {
  const t = useT();
  if (!isItemStatus(status)) return <StatusBadge label={status} />;
  return <StatusBadge tone={ITEM_STATUS_TONE[status]} label={t(`itemStatus.${status}`)} />;
}

const PRICE_TONE: Record<PriceStatusCode, "neutral" | "yamabuki" | "matcha" | "shu"> = {
  NOT_PRICED: "neutral",
  QUOTED: "yamabuki",
  ACCEPTED: "matcha",
  REJECTED: "shu",
};

function isPriceStatus(s: string): s is PriceStatusCode {
  return (PRICE_STATUSES as readonly string[]).includes(s);
}

export function PriceStatusBadge({ status }: { status: string }) {
  const t = useT();
  if (!isPriceStatus(status)) return <StatusBadge tone="neutral" label={status} />;
  return <StatusBadge tone={PRICE_TONE[status]} label={t(`priceStatus.${status}`)} />;
}

export function OrderStatusBadge({ status }: { status: string }) {
  const t = useT();
  const known = (ORDER_STATUSES as readonly string[]).includes(status);
  return (
    <StatusBadge
      tone={ORDER_STATUS_TONE[status] ?? "neutral"}
      label={known ? t(`enums.orderStatus.${status as (typeof ORDER_STATUSES)[number]}`) : status}
    />
  );
}
