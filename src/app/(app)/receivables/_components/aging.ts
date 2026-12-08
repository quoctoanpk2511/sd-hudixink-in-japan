import { agingBucket, agingDays, type AgingBucket } from "@/lib/receivables";

export const AGING_VARIANT: Record<AgingBucket, "neutral" | "yamabuki" | "shu"> = {
  "0-7": "neutral",
  "8-30": "yamabuki",
  "31-60": "shu",
  ">60": "shu",
};

/** Tuổi nợ của khoản giao cũ nhất chưa thu; null nếu không còn nợ. */
export function agingOf(balanceVnd: number, oldestUnpaidAt: string | null, now: Date) {
  if (!(balanceVnd > 0)) return null;
  const days = agingDays(oldestUnpaidAt, now);
  if (days == null) return null;
  return { days, variant: AGING_VARIANT[agingBucket(days)] };
}
