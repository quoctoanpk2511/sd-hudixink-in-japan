import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { StatCard } from "@/components/ui/stat-card";
import { getT } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { Table, TBody, TCell, THead, THeadCell, TRow } from "./table-parts";
import { countIssues, issueLabel, visibleIssues } from "../_lib/issues";

const LIMIT = 300;

export async function QualityTab({ canViewCost }: { canViewCost: boolean }) {
  const t = await getT();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("v_data_quality")
    .select("id, sales_order_id, so_number, customer_name, line_no, requested_text, product_name, qty, batch_code, issues, review_reason")
    .order("so_number")
    .order("line_no")
    .limit(LIMIT);
  if (error) throw error;

  const viewer = { canViewCost };
  const rows = (data ?? [])
    .map((r) => ({ ...r, shown: visibleIssues(r.issues, viewer) }))
    .filter((r) => r.shown.length > 0);

  if (rows.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={CheckCircle2}
          title={t("reports.quality.emptyTitle")}
          description={t("reports.quality.emptyBody")}
        />
      </Card>
    );
  }

  const summary = countIssues(rows, viewer);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label={t("reports.quality.needsAction")} value={rows.length} tone="yamabuki" />
        {summary.map((s) => (
          <StatCard key={s.code} label={issueLabel(s.code, t)} value={s.count} />
        ))}
      </div>
      {!canViewCost ? (
        <Alert variant="info">{t("reports.quality.hiddenCost")}</Alert>
      ) : null}
      {data && data.length >= LIMIT ? (
        <Alert variant="warning">{t("reports.quality.limit", { n: LIMIT })}</Alert>
      ) : null}
      <Table caption={t("reports.quality.caption")}>
        <THead>
          <tr>
            <THeadCell>{t("reports.quality.colOrder")}</THeadCell>
            <THeadCell>{t("reports.quality.colCustomer")}</THeadCell>
            <THeadCell>{t("reports.quality.colProduct")}</THeadCell>
            <THeadCell align="right">{t("reports.quality.colQty")}</THeadCell>
            <THeadCell>{t("reports.quality.colBatch")}</THeadCell>
            <THeadCell>{t("reports.quality.colMissing")}</THeadCell>
          </tr>
        </THead>
        <TBody>
          {rows.map((r) => (
            <TRow key={r.id}>
              <TCell className="whitespace-nowrap">
                <Link
                  href={`/orders/${r.sales_order_id}`}
                  className="inline-flex min-h-11 items-center text-primary underline-offset-4 hover:underline"
                >
                  {t("reports.quality.orderItem", { so: r.so_number, n: r.line_no })}
                </Link>
              </TCell>
              <TCell className="whitespace-nowrap">{r.customer_name ?? "—"}</TCell>
              <TCell className="min-w-56">{r.product_name ?? r.requested_text}</TCell>
              <TCell align="right">{r.qty}</TCell>
              <TCell>{r.batch_code ?? "—"}</TCell>
              <TCell>
                <span className="flex flex-wrap gap-1.5">
                  {r.shown.map((c) => (
                    <Badge key={c} variant={c === "needs_review" ? "yamabuki" : "shu"}>
                      {issueLabel(c, t)}
                    </Badge>
                  ))}
                </span>
              </TCell>
            </TRow>
          ))}
        </TBody>
      </Table>
    </div>
  );
}
