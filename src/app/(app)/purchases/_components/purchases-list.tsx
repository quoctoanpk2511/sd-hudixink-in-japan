import Link from "next/link";
import { ReceiptText } from "lucide-react";
import { DataList } from "@/components/data/data-list";
import { Pagination } from "@/components/data/pagination";
import { AccessDenied } from "@/components/layout/access-denied";
import { getSessionUser } from "@/components/layout/session";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { can } from "@/lib/auth";
import { formatDate, formatJPY, formatVND } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { purchaseTotalJpy } from "../_lib/purchase-logic";

const PAGE_SIZE = 20;

type PurchaseRow = {
  id: string;
  po_number: string;
  purchase_date: string;
  fx_rate_jpy_vnd: number;
  status: string;
  vendors: { name: string } | null;
  purchase_items: { id: string; qty: number }[];
};

export function PurchaseStatusBadge({ status }: { status: string }) {
  return status === "CANCELLED" ? <Badge variant="neutral">Đã huỷ</Badge> : <Badge variant="indigo">Đang mở</Badge>;
}

export async function PurchasesList({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await getSessionUser();
  if (!can(user, "purchase.write")) return <AccessDenied />;

  const sp = await searchParams;
  const rawPage = Array.isArray(sp.page) ? sp.page[0] : sp.page;
  const page = Math.max(1, Number.parseInt(rawPage ?? "1", 10) || 1);
  const from = (page - 1) * PAGE_SIZE;

  const supabase = await createClient();
  const { data, error, count } = await supabase
    .from("purchases")
    .select("id, po_number, purchase_date, fx_rate_jpy_vnd, status, vendors(name), purchase_items(id, qty)", {
      count: "exact",
    })
    .order("purchase_date", { ascending: false })
    .order("po_number", { ascending: false })
    .range(from, from + PAGE_SIZE - 1);
  if (error) return <Alert variant="error">Không tải được danh sách phiếu mua.</Alert>;

  const rows = (data ?? []) as unknown as PurchaseRow[];
  if ((count ?? 0) === 0) {
    return (
      <Card>
        <EmptyState
          icon={ReceiptText}
          title="Chưa có phiếu mua nào"
          description="Tạo phiếu đầu tiên từ các dòng đơn đã chốt."
          action={
            <Link href="/purchases/new" className={buttonVariants()}>
              Đi mua
            </Link>
          }
        />
      </Card>
    );
  }

  // Giá ¥ đọc qua view (cột đã khoá ở DB); thiếu finance.view_cost thì giá là NULL → không hiện tổng.
  const purchaseIds = rows.map((r) => r.id);
  const costs = new Map<string, number | null>();
  if (purchaseIds.length > 0) {
    const { data: costRows, error: costError } = await supabase
      .from("v_purchase_item_costs")
      .select("purchase_item_id, unit_cost_jpy")
      .in("purchase_id", purchaseIds);
    if (costError) return <Alert variant="error">Không tải được giá phiếu mua.</Alert>;
    for (const c of costRows ?? []) if (c.purchase_item_id) costs.set(c.purchase_item_id, c.unit_cost_jpy);
  }
  const totalJpy = (r: PurchaseRow) =>
    purchaseTotalJpy(r.purchase_items.map((i) => ({ qty: i.qty, unitCostJpy: costs.get(i.id) ?? null })));

  return (
    <div className="space-y-4">
      <DataList
        caption="Danh sách phiếu mua"
        rows={rows}
        rowKey={(r) => r.id}
        columns={[
          {
            key: "po",
            header: "Số phiếu",
            primary: true,
            cell: (r) => (
              <Link
                href={`/purchases/${r.id}`}
                className="inline-flex min-h-11 items-center font-medium text-primary tabular-nums underline-offset-4 hover:underline lg:min-h-0"
              >
                {r.po_number}
              </Link>
            ),
          },
          { key: "vendor", header: "Người bán", cell: (r) => r.vendors?.name ?? "—" },
          { key: "date", header: "Ngày mua", cell: (r) => formatDate(r.purchase_date) },
          {
            key: "fx",
            header: "Tỷ giá đã chốt",
            align: "right",
            cell: (r) => `1 ¥ = ${formatVND(r.fx_rate_jpy_vnd)}`,
          },
          { key: "lines", header: "Số dòng", align: "right", cell: (r) => r.purchase_items.length },
          {
            key: "total",
            header: "Tổng JPY",
            align: "right",
            cell: (r) => {
              const t = totalJpy(r);
              return t == null ? <span className="text-ink-muted">Ẩn</span> : formatJPY(t);
            },
          },
          { key: "status", header: "Trạng thái", cell: (r) => <PurchaseStatusBadge status={r.status} /> },
        ]}
      />
      <Pagination page={page} pageSize={PAGE_SIZE} total={count ?? 0} basePath="/purchases" />
    </div>
  );
}
