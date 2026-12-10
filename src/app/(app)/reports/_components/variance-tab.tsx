import Link from "next/link";
import { Scale } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { StatCard } from "@/components/ui/stat-card";
import { getT } from "@/i18n/server";
import { formatVND } from "@/lib/format";
import { cn } from "@/lib/utils";
import { loadReportItems } from "../_lib/load-items";
import { isCountable, itemVariance, type Variance } from "../_lib/profit";
import { Table, TBody, TCell, THead, THeadCell, TRow } from "./table-parts";

const TOP = 20;

function Diff({ value }: { value: number }) {
  return (
    <span className={cn("font-medium", value < 0 ? "text-shu-ink" : value > 0 ? "text-matcha-ink" : "")}>
      {`${value > 0 ? "+" : ""}${formatVND(value)}`}
    </span>
  );
}

function sum(list: Variance[]): Variance {
  return list.reduce((s, v) => ({ estimated: s.estimated + v.estimated, actual: s.actual + v.actual, diff: s.diff + v.diff }), {
    estimated: 0,
    actual: 0,
    diff: 0,
  });
}

export async function VarianceTab({ allowed }: { allowed: boolean }) {
  const t = await getT();
  if (!allowed) return <Alert variant="info">{t("reports.variance.needAccess")}</Alert>;
  const items = await loadReportItems();
  const lines = items.flatMap((i) => {
    const v = itemVariance(i);
    return v ? [{ item: i, ...v }] : [];
  });
  if (lines.length === 0) {
    return (
      <Card>
        <EmptyState icon={Scale} title={t("reports.variance.emptyTitle")} description={t("reports.variance.emptyBody")} />
      </Card>
    );
  }
  const all = sum(lines);
  const skipped = items.filter((i) => isCountable(i) && i.price_status === "ACCEPTED").length - lines.length;

  const batches = new Map<string, { label: string; lines: Variance[] }>();
  for (const l of lines) {
    const key = l.item.batch_id ?? "none";
    const b = batches.get(key) ?? { label: l.item.batch_code ?? t("reports.variance.noBatch"), lines: [] };
    b.lines.push(l);
    batches.set(key, b);
  }
  const byBatch = [...batches]
    .map(([key, b]) => ({ key, label: b.label, n: b.lines.length, ...sum(b.lines) }))
    .sort((a, b) => b.label.localeCompare(a.label));
  const top = lines
    .filter((l) => l.diff !== 0)
    .sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff))
    .slice(0, TOP);

  const money = (v: Variance) => (
    <>
      <TCell align="right">{formatVND(v.estimated)}</TCell>
      <TCell align="right">{formatVND(v.actual)}</TCell>
      <TCell align="right">
        <Diff value={v.diff} />
      </TCell>
    </>
  );
  const moneyHead = (
    <>
      <THeadCell align="right">{t("reports.variance.estimated")}</THeadCell>
      <THeadCell align="right">{t("reports.variance.actual")}</THeadCell>
      <THeadCell align="right">{t("reports.variance.diff")}</THeadCell>
    </>
  );

  return (
    <div className="space-y-6">
      <p className="text-sm text-ink-muted">
        {t("reports.variance.rule")} {skipped > 0 ? t("reports.variance.skipped", { n: skipped }) : null}
      </p>
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label={t("reports.variance.estimated")} value={formatVND(all.estimated)} />
        <StatCard label={t("reports.variance.actual")} value={formatVND(all.actual)} tone="ai" />
        <StatCard label={t("reports.variance.diff")} value={<Diff value={all.diff} />} tone={all.diff < 0 ? "shu" : "matcha"} />
      </div>
      <Table caption={t("reports.variance.captionBatches")}>
        <THead>
          <tr>
            <THeadCell>{t("reports.batches.colBatch")}</THeadCell>
            <THeadCell align="right">{t("reports.batches.colItems")}</THeadCell>
            {moneyHead}
          </tr>
        </THead>
        <TBody>
          {byBatch.map((b) => (
            <TRow key={b.key}>
              <TCell className="font-medium">{b.label}</TCell>
              <TCell align="right">{b.n}</TCell>
              {money(b)}
            </TRow>
          ))}
        </TBody>
      </Table>
      {top.length > 0 ? (
        <section className="space-y-3">
          <h2 className="font-serif text-lg font-semibold">{t("reports.variance.topTitle")}</h2>
          <Table caption={t("reports.variance.topTitle")}>
            <THead>
              <tr>
                <THeadCell>{t("reports.quality.colOrder")}</THeadCell>
                <THeadCell>{t("reports.quality.colProduct")}</THeadCell>
                {moneyHead}
              </tr>
            </THead>
            <TBody>
              {top.map((l) => (
                <TRow key={l.item.id}>
                  <TCell className="whitespace-nowrap">
                    <Link
                      href={`/orders/${l.item.sales_order_id}`}
                      className="inline-flex min-h-11 items-center text-primary underline-offset-4 hover:underline"
                    >
                      {t("reports.quality.orderItem", { so: l.item.so_number, n: l.item.line_no })}
                    </Link>
                  </TCell>
                  <TCell className="min-w-56">{l.item.product_name ?? l.item.requested_text}</TCell>
                  {money(l)}
                </TRow>
              ))}
            </TBody>
          </Table>
        </section>
      ) : null}
    </div>
  );
}
