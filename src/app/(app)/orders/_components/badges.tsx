import { StatusBadge } from "@/components/ui/status-badge";
import {
  ITEM_STATUS_LABEL,
  ITEM_STATUS_TONE,
  PRICE_STATUS_LABEL,
  isItemStatus,
  type PriceStatusCode,
} from "@/lib/order-status";
import { ORDER_STATUS_LABEL, ORDER_STATUS_TONE } from "../_lib/order-logic";

export function ItemStatusBadge({ status }: { status: string }) {
  if (!isItemStatus(status)) return <StatusBadge label={status} />;
  return <StatusBadge tone={ITEM_STATUS_TONE[status]} label={ITEM_STATUS_LABEL[status]} />;
}

const PRICE_TONE: Record<PriceStatusCode, "neutral" | "yamabuki" | "matcha" | "shu"> = {
  NOT_PRICED: "neutral",
  QUOTED: "yamabuki",
  ACCEPTED: "matcha",
  REJECTED: "shu",
};

export function PriceStatusBadge({ status }: { status: string }) {
  const label = PRICE_STATUS_LABEL[status as PriceStatusCode] ?? status;
  return <StatusBadge tone={PRICE_TONE[status as PriceStatusCode] ?? "neutral"} label={label} />;
}

export function OrderStatusBadge({ status }: { status: string }) {
  return <StatusBadge tone={ORDER_STATUS_TONE[status] ?? "neutral"} label={ORDER_STATUS_LABEL[status] ?? status} />;
}
