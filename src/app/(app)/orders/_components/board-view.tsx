import { getT } from "@/i18n/server";
import type { CurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Alert } from "@/components/ui/alert";
import { SearchBox } from "@/components/data/search-box";
import { BOARD_STATUSES, boardColumns, type BoardCard } from "../_lib/board";
import { sanitizeSearch } from "../_lib/order-logic";
import { KanbanBoard } from "./kanban-board";

const LIMIT = 500;

/** Bảng Kanban: mọi mục đang chạy, xếp theo trạng thái hàng. */
export async function BoardView({ user, q }: { user: CurrentUser; q?: string }) {
  const t = await getT();
  const supabase = await createClient();
  let query = supabase
    .from("v_order_item_details")
    .select("id, sales_order_id, so_number, line_no, requested_text, product_name, variant_label, customer_name, qty, status, price_status, needs_review, batch_code", {
      count: "exact",
    })
    .in("status", [...BOARD_STATUSES])
    .order("order_date", { ascending: false })
    .order("so_number", { ascending: false })
    .order("line_no")
    .limit(LIMIT);
  const term = sanitizeSearch(q);
  if (term) {
    query = query.or(`so_number.ilike.%${term}%,customer_name.ilike.%${term}%,requested_text.ilike.%${term}%,product_name.ilike.%${term}%`);
  }
  const { data, count, error } = await query;
  if (error) throw error;

  const cards: BoardCard[] = (data ?? []).map((r) => ({
    id: r.id,
    orderId: r.sales_order_id,
    soNumber: r.so_number,
    lineNo: r.line_no,
    title: r.product_name
      ? `${r.product_name}${r.variant_label && r.variant_label !== "Mặc định" ? ` · ${r.variant_label}` : ""}`
      : r.requested_text,
    customer: r.customer_name,
    qty: r.qty,
    status: r.status,
    priceStatus: r.price_status,
    needsReview: r.needs_review,
    batchCode: r.batch_code,
  }));

  return (
    <>
      <SearchBox defaultValue={q ?? ""} placeholder={t("orders.items.searchPlaceholder")} label={t("orders.items.searchLabel")} className="sm:max-w-md" />
      {(count ?? 0) > cards.length ? <Alert variant="warning">{t("orders.board.limit", { n: cards.length, total: count ?? 0 })}</Alert> : null}
      <KanbanBoard cards={cards} columns={boardColumns(user.permissions)} permissions={user.permissions} />
    </>
  );
}
