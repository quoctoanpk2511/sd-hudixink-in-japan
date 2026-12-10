import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { StatCard } from "@/components/ui/stat-card";
import { getT } from "@/i18n/server";
import { countQuoteQueues } from "./quotes-count";

export async function QuotesTab() {
  const t = await getT();
  const { queue, waiting, oldestDays } = await countQuoteQueues();

  const cards = [
    { label: t("reports.quotes.queue"), value: queue, hint: t("reports.quotes.queueHint"), tone: "yamabuki" as const },
    { label: t("reports.quotes.waiting"), value: waiting, hint: t("reports.quotes.waitingHint"), tone: "ai" as const },
    { label: t("reports.quotes.oldest"), value: oldestDays === null ? "—" : t("reports.quotes.oldestValue", { n: oldestDays }), hint: t("reports.quotes.oldestHint"), tone: "neutral" as const },
  ];

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        {cards.map((c) => (
          <StatCard key={c.label} label={c.label} value={c.value} hint={c.hint} tone={c.tone} />
        ))}
      </div>
      <Link
        href="/quotes?tab=queue"
        className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-primary underline-offset-4 hover:underline"
      >
        {t("reports.quotes.open")}
        <ArrowRight aria-hidden="true" className="size-4" />
      </Link>
    </div>
  );
}
