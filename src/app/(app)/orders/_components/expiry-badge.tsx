import { getT } from "@/i18n/server";
import { formatDate } from "@/lib/format";
import { StatusBadge } from "@/components/ui/status-badge";
import { expiryTone, type Expiry } from "../_lib/expiry";

export async function ExpiryBadge({ expiry }: { expiry: Expiry }) {
  const t = await getT();
  const date = formatDate(expiry.date);
  const label = !expiry.warning
    ? t("orders.expiry.date", { date })
    : expiry.daysLeft < 0
      ? t("orders.expiry.expired", { date })
      : expiry.daysLeft === 0
        ? t("orders.expiry.today", { date })
        : t("orders.expiry.soon", { date, n: expiry.daysLeft });
  return <StatusBadge tone={expiryTone(expiry)} label={label} />;
}
