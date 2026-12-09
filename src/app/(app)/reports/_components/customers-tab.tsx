import { Users } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, TBody, TCell, TFootRow, THead, THeadCell, TRow } from "./table-parts";
import { formatVND } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export async function CustomersTab({
  canReadPayments,
  canViewPrice,
}: {
  canReadPayments: boolean;
  canViewPrice: boolean;
}) {
  // Doanh thu / công nợ theo khách tính từ giá bán; DB trả null khi thiếu finance.view_price.
  if (!canViewPrice) {
    return <Alert variant="info">Báo cáo theo khách cần quyền xem giá bán (finance.view_price).</Alert>;
  }
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("v_customer_balance")
    .select("customer_id, code, name, ordered_vnd, delivered_vnd, paid_vnd, balance_vnd, order_count")
    .order("ordered_vnd", { ascending: false })
    .limit(300);
  if (error) throw error;
  const rows = (data ?? []).filter((r) => (r.ordered_vnd ?? 0) > 0 || (r.paid_vnd ?? 0) !== 0 || (r.order_count ?? 0) > 0);

  if (rows.length === 0) {
    return (
      <Card>
        <EmptyState icon={Users} title="Chưa có dữ liệu khách" description="Khách có đơn hàng sẽ hiện ở đây." />
      </Card>
    );
  }

  const sum = (k: "ordered_vnd" | "delivered_vnd" | "paid_vnd" | "balance_vnd") =>
    rows.reduce((s, r) => s + (r[k] ?? 0), 0);

  return (
    <div className="space-y-4">
      {!canReadPayments ? (
        <Alert variant="info">Bạn không có quyền xem thanh toán nên cột Đã trả và Còn nợ được ẩn.</Alert>
      ) : null}
      <Table caption="Doanh thu theo khách hàng">
        <THead>
          <tr>
            <THeadCell>Khách hàng</THeadCell>
            <THeadCell align="right">Số đơn</THeadCell>
            <THeadCell align="right">Đã đặt</THeadCell>
            <THeadCell align="right">Đã giao</THeadCell>
            {canReadPayments ? (
              <>
                <THeadCell align="right">Đã trả</THeadCell>
                <THeadCell align="right">Còn nợ</THeadCell>
              </>
            ) : null}
          </tr>
        </THead>
        <TBody>
          {rows.map((r) => (
            <TRow key={r.customer_id}>
              <TCell>
                <span className="font-medium">{r.name}</span>
                <span className="ml-2 text-xs text-ink-muted">{r.code}</span>
              </TCell>
              <TCell align="right">{r.order_count ?? 0}</TCell>
              <TCell align="right">{formatVND(r.ordered_vnd)}</TCell>
              <TCell align="right">{formatVND(r.delivered_vnd)}</TCell>
              {canReadPayments ? (
                <>
                  <TCell align="right">{formatVND(r.paid_vnd)}</TCell>
                  <TCell align="right" className={(r.balance_vnd ?? 0) > 0 ? "font-medium text-shu-ink" : undefined}>
                    {formatVND(r.balance_vnd)}
                  </TCell>
                </>
              ) : null}
            </TRow>
          ))}
        </TBody>
        <tfoot>
          <TFootRow>
            <TCell className="font-semibold">Tổng ({rows.length} khách)</TCell>
            <TCell align="right">{rows.reduce((s, r) => s + (r.order_count ?? 0), 0)}</TCell>
            <TCell align="right" className="font-semibold">{formatVND(sum("ordered_vnd"))}</TCell>
            <TCell align="right" className="font-semibold">{formatVND(sum("delivered_vnd"))}</TCell>
            {canReadPayments ? (
              <>
                <TCell align="right" className="font-semibold">{formatVND(sum("paid_vnd"))}</TCell>
                <TCell align="right" className="font-semibold">{formatVND(sum("balance_vnd"))}</TCell>
              </>
            ) : null}
          </TFootRow>
        </tfoot>
      </Table>
    </div>
  );
}
