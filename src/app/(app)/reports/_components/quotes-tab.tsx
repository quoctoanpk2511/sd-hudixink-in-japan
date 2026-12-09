import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { StatCard } from "@/components/ui/stat-card";
import { countQuoteQueues } from "./quotes-count";

export async function QuotesTab() {
  const { queue, waiting, oldestDays } = await countQuoteQueues();

  const cards = [
    { label: "Chờ báo giá", value: queue, hint: "Dòng đã mua, chưa có giá hoặc khách từ chối", tone: "yamabuki" as const },
    { label: "Chờ khách phản hồi", value: waiting, hint: "Đã báo giá, khách chưa trả lời", tone: "ai" as const },
    { label: "Báo giá lâu nhất", value: oldestDays === null ? "—" : `${oldestDays} ngày`, hint: "Số ngày kể từ ngày báo giá, chỉ để theo dõi", tone: "neutral" as const },
  ];

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        {cards.map((c) => (
          <StatCard key={c.label} label={c.label} value={c.value} hint={c.hint} tone={c.tone} />
        ))}
      </div>
      <Link
        href="/quotes"
        className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-primary underline-offset-4 hover:underline"
      >
        Mở trang Báo giá để xử lý
        <ArrowRight aria-hidden="true" className="size-4" />
      </Link>
    </div>
  );
}
