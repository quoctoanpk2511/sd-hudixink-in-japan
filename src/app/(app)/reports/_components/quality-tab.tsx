import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { StatCard } from "@/components/ui/stat-card";
import { createClient } from "@/lib/supabase/server";
import { Table, TBody, TCell, THead, THeadCell, TRow } from "./table-parts";
import { countIssues, issueLabel, visibleIssues } from "../_lib/issues";

const LIMIT = 300;

export async function QualityTab({ canViewCost }: { canViewCost: boolean }) {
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
          title="Dữ liệu đầy đủ"
          description="Không có dòng nào thiếu dữ liệu để tính doanh thu và lợi nhuận."
        />
      </Card>
    );
  }

  const summary = countIssues(rows, viewer);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Dòng cần xử lý" value={rows.length} tone="yamabuki" />
        {summary.map((s) => (
          <StatCard key={s.code} label={s.label} value={s.count} />
        ))}
      </div>
      {!canViewCost ? (
        <Alert variant="info">Các vấn đề về giá vốn, cước, đóng gói được ẩn vì bạn không có quyền xem giá vốn.</Alert>
      ) : null}
      {data && data.length >= LIMIT ? (
        <Alert variant="warning">Chỉ hiển thị {LIMIT} dòng đầu tiên.</Alert>
      ) : null}
      <Table caption="Dòng thiếu dữ liệu">
        <THead>
          <tr>
            <THeadCell>Đơn</THeadCell>
            <THeadCell>Khách</THeadCell>
            <THeadCell>Sản phẩm</THeadCell>
            <THeadCell align="right">SL</THeadCell>
            <THeadCell>Đợt</THeadCell>
            <THeadCell>Còn thiếu</THeadCell>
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
                  {r.so_number} · dòng {r.line_no}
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
                      {issueLabel(c)}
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
