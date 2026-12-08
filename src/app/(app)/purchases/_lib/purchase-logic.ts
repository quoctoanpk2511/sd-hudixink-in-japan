/**
 * Logic thuần cho module Phiếu mua (không phụ thuộc next / supabase) để test bằng Vitest.
 */
import { costVndPerUnit } from "@/lib/finance";

export type PurchasableLine = {
  id: string;
  soNumber: string;
  customerName: string;
  /** Khoá gom nhóm: biến thể; thiếu thì dùng tên hiển thị. */
  groupKey: string;
  name: string;
  qty: number;
  /** Giá vốn tham khảo của biến thể (JPY / đv). */
  refCostJpy: number | null;
};

export type LineGroup<T> = { key: string; name: string; totalQty: number; lines: T[] };

/** Gom dòng theo sản phẩm / biến thể; nhóm xếp theo tên, dòng giữ thứ tự đầu vào. */
export function groupByProduct<T extends { groupKey: string; name: string; qty: number }>(
  lines: readonly T[],
): LineGroup<T>[] {
  const map = new Map<string, LineGroup<T>>();
  for (const l of lines) {
    let g = map.get(l.groupKey);
    if (!g) {
      g = { key: l.groupKey, name: l.name, totalQty: 0, lines: [] };
      map.set(l.groupKey, g);
    }
    g.totalQty += l.qty;
    g.lines.push(l);
  }
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name, "vi"));
}

export type PurchaseSelection = { qty: number; unitCostJpy: number | null };

/** Tổng JPY và VND (theo tỷ giá hiện hành, làm tròn từng đơn vị như SQL) của các dòng đã chọn. */
export function purchaseTotals(
  lines: readonly PurchaseSelection[],
  fxRate: number,
): { jpy: number; vnd: number; missingCost: number } {
  let jpy = 0;
  let vnd = 0;
  let missingCost = 0;
  for (const l of lines) {
    if (l.unitCostJpy == null) {
      missingCost += 1;
      continue;
    }
    jpy += l.qty * l.unitCostJpy;
    vnd += l.qty * costVndPerUnit(l.unitCostJpy, fxRate);
  }
  return { jpy, vnd, missingCost };
}

export type PurchaseFormParse = {
  vendorId: unknown;
  purchaseDate: unknown;
  note: unknown;
  items: { orderItemId: string; qty: unknown; unitCostJpy: unknown }[];
};

const str = (v: FormDataEntryValue | null) => (typeof v === "string" ? v : undefined);

/** FormData -> input của createPurchaseSchema. Đơn giá `cost:<id>` (¥/đv), số lượng `qty:<id>`. Thiếu -> undefined. */
export function parsePurchaseForm(fd: FormData): PurchaseFormParse {
  const ids = fd.getAll("ids").map(String);
  return {
    vendorId: str(fd.get("vendorId")),
    purchaseDate: str(fd.get("purchaseDate")),
    note: str(fd.get("note")),
    items: ids.map((id) => {
      const cost = str(fd.get(`cost:${id}`));
      return {
        orderItemId: id,
        qty: str(fd.get(`qty:${id}`)),
        unitCostJpy: cost === "" ? undefined : cost,
      };
    }),
  };
}

/** `intent` = "oos:<id>" -> id dòng cần đánh dấu Hết hàng; ngược lại null. */
export function parseOutOfStockIntent(fd: FormData): string | null {
  const intent = String(fd.get("intent") ?? "");
  return intent.startsWith("oos:") ? intent.slice(4) || null : null;
}
