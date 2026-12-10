import { getT } from "@/i18n/server";
import { formatPercent, formatVND } from "@/lib/format";
import type { GroupRow, Totals } from "../_lib/profit";
import { Table, TBody, TCell, TFootRow, THead, THeadCell, TRow } from "./table-parts";

/** Bảng doanh thu / lợi nhuận theo nhóm (sản phẩm, thương hiệu, danh mục, tháng). */
export async function TotalsTable({
  rows,
  total,
  firstColumn,
  caption,
  canViewProfit,
}: {
  rows: GroupRow[];
  total: Totals;
  firstColumn: string;
  caption: string;
  canViewProfit: boolean;
}) {
  const t = await getT();
  const cells = (r: Totals) => (
    <>
      <TCell align="right">{r.qty}</TCell>
      <TCell align="right">{formatVND(r.revenue)}</TCell>
      <TCell align="right">{formatVND(r.expected)}</TCell>
      {canViewProfit ? (
        <>
          <TCell align="right">{formatVND(r.cost)}</TCell>
          <TCell align="right" className={(r.profit ?? 0) < 0 ? "font-medium text-shu-ink" : "font-medium"}>
            {formatVND(r.profit)}
          </TCell>
          <TCell align="right">{formatPercent(r.margin)}</TCell>
          <TCell align="right">{r.incomplete}</TCell>
        </>
      ) : null}
    </>
  );
  return (
    <Table caption={caption}>
      <THead>
        <tr>
          <THeadCell>{firstColumn}</THeadCell>
          <THeadCell align="right">{t("reports.quality.colQty")}</THeadCell>
          <THeadCell align="right">{t("reports.batches.colRevenue")}</THeadCell>
          <THeadCell align="right">{t("reports.batches.colExpected")}</THeadCell>
          {canViewProfit ? (
            <>
              <THeadCell align="right">{t("reports.batches.colCost")}</THeadCell>
              <THeadCell align="right">{t("reports.batches.colProfit")}</THeadCell>
              <THeadCell align="right">{t("reports.batches.colMargin")}</THeadCell>
              <THeadCell align="right">{t("reports.totals.colIncomplete")}</THeadCell>
            </>
          ) : null}
        </tr>
      </THead>
      <TBody>
        {rows.map((r) => (
          <TRow key={r.key}>
            <TCell className="max-w-72 min-w-32 font-medium">{r.label}</TCell>
            {cells(r)}
          </TRow>
        ))}
      </TBody>
      <tfoot>
        <TFootRow className="font-semibold">
          <TCell>{t("reports.totals.total")}</TCell>
          {cells(total)}
        </TFootRow>
      </tfoot>
    </Table>
  );
}
