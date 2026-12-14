/**
 * Logic thuần cho module Phiếu mua (không phụ thuộc next / supabase) để test bằng Vitest.
 */
import type { CostCurrency } from "@/lib/cost-currency";
import { costVndPerUnit } from "@/lib/finance";

export type PurchasableLine = {
  id: string;
  soNumber: string;
  customerName: string;
  /** Khoá gom nhóm: biến thể; thiếu thì dùng tên hiển thị. */
  groupKey: string;
  name: string;
  qty: number;
  /** Giá vốn tham khảo của biến thể (theo tiền tệ giá mua / đv). */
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

/**
 * Tổng theo tiền tệ giá mua (amount) và quy ra VND (làm tròn từng đơn vị như SQL) của các dòng đã chọn.
 * `factor` là hệ số quy ra VND: 1 ở chế độ VND, tỷ giá ở chế độ JPY (xem costFactor).
 */
export function purchaseTotals(
  lines: readonly PurchaseSelection[],
  factor: number,
): { amount: number; vnd: number; missingCost: number } {
  let amount = 0;
  let vnd = 0;
  let missingCost = 0;
  for (const l of lines) {
    if (l.unitCostJpy == null) {
      missingCost += 1;
      continue;
    }
    amount += l.qty * l.unitCostJpy;
    vnd += l.qty * costVndPerUnit(l.unitCostJpy, factor);
  }
  return { amount, vnd, missingCost };
}

export type PurchaseFormParse = {
  vendorId: unknown;
  purchaseDate: unknown;
  note: unknown;
  items: { orderItemId: string; qty: unknown; unitCostJpy: unknown }[];
};

const str = (v: FormDataEntryValue | null) => (typeof v === "string" ? v : undefined);

/** FormData -> input của createPurchaseSchema. Đơn giá `cost:<id>` (theo tiền tệ giá mua, /đv), số lượng `qty:<id>`. Thiếu -> undefined. */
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

// -----------------------------------------------------------------------------
// Danh sách đi mua theo người bán (PLAN §3.4 P1, §6). Gom theo lịch sử mua (§10 quyết định 2026-12-09):
// món từng mua ở cửa hàng nào thì hiện trong danh sách của cửa hàng đó, kèm giá lần gần nhất ở đó.
// Món chưa từng mua (hoặc chưa khớp sản phẩm) nằm ở nhóm "Chưa rõ nơi mua".
// -----------------------------------------------------------------------------

/** Một lần mua trong quá khứ (dòng phiếu mua chưa huỷ, có người bán). */
export type PurchaseHistoryEntry = {
  variantId: string;
  vendorId: string;
  vendorName: string;
  /** null khi người xem thiếu finance.view_cost. */
  unitCostJpy: number | null;
  /** Tiền tệ của giá trên (phiếu có thể nhập bằng VND hoặc JPY); thiếu = VND. */
  currency?: CostCurrency;
  purchaseDate: string;
  /** Số lần mua mà mục này đại diện (dữ liệu đã gom sẵn ở DB); mặc định 1. */
  timesBought?: number;
};

/** Một món (gom theo biến thể) cần mua, như trong danh sách của một cửa hàng. */
export type ShoppingItem<T> = {
  key: string;
  name: string;
  totalQty: number;
  lines: T[];
  /** Giá / đv lần gần nhất ở cửa hàng này (theo tiền tệ giá mua). */
  lastCostJpy: number | null;
  /** Tiền tệ của lastCostJpy. */
  lastCurrency: CostCurrency;
  lastDate: string | null;
  timesBought: number;
  /** Cửa hàng khác từng bán rẻ hơn (giá lần gần nhất ở đó, cùng tiền tệ), nếu có. */
  cheaperAt: { vendorName: string; costJpy: number } | null;
};

export type ShoppingVendor<T> = {
  /** null = "Chưa rõ nơi mua". */
  vendorId: string | null;
  vendorName: string;
  items: ShoppingItem<T>[];
};

type VendorStat = {
  vendorId: string;
  vendorName: string;
  lastCostJpy: number | null;
  currency: CostCurrency;
  lastDate: string;
  times: number;
};

/** Lần mua gần nhất theo (biến thể, người bán). */
function statsByVariant(history: readonly PurchaseHistoryEntry[]): Map<string, Map<string, VendorStat>> {
  const out = new Map<string, Map<string, VendorStat>>();
  for (const h of history) {
    let byVendor = out.get(h.variantId);
    if (!byVendor) out.set(h.variantId, (byVendor = new Map()));
    const s = byVendor.get(h.vendorId);
    if (!s) {
      byVendor.set(h.vendorId, {
        vendorId: h.vendorId,
        vendorName: h.vendorName,
        lastCostJpy: h.unitCostJpy,
        currency: h.currency ?? "VND",
        lastDate: h.purchaseDate,
        times: h.timesBought ?? 1,
      });
    } else {
      s.times += h.timesBought ?? 1;
      if (h.purchaseDate > s.lastDate) {
        s.lastDate = h.purchaseDate;
        s.lastCostJpy = h.unitCostJpy;
        s.currency = h.currency ?? "VND";
      }
    }
  }
  return out;
}

/**
 * Dựng danh sách đi mua. Một món có thể xuất hiện ở nhiều cửa hàng (mọi nơi từng mua).
 * Cửa hàng xếp theo số món giảm dần rồi theo tên; "Chưa rõ nơi mua" luôn cuối. Món trong cửa hàng xếp theo tên.
 */
export function buildShoppingList<T extends { groupKey: string; name: string; qty: number; variantId: string | null }>(
  lines: readonly T[],
  history: readonly PurchaseHistoryEntry[],
): ShoppingVendor<T>[] {
  const stats = statsByVariant(history);
  const products = groupByProduct(lines);
  const vendors = new Map<string, ShoppingVendor<T>>();
  const unknown: ShoppingVendor<T> = { vendorId: null, vendorName: "Chưa rõ nơi mua", items: [] };

  for (const g of products) {
    const variantId = g.lines[0]?.variantId ?? null;
    const byVendor = variantId ? stats.get(variantId) : undefined;
    const base = { key: g.key, name: g.name, totalQty: g.totalQty, lines: g.lines };
    if (!byVendor || byVendor.size === 0) {
      unknown.items.push({ ...base, lastCostJpy: null, lastCurrency: "VND", lastDate: null, timesBought: 0, cheaperAt: null });
      continue;
    }
    for (const s of byVendor.values()) {
      let cheaperAt: ShoppingItem<T>["cheaperAt"] = null;
      if (s.lastCostJpy != null) {
        for (const o of byVendor.values()) {
          if (o.vendorId === s.vendorId || o.currency !== s.currency || o.lastCostJpy == null || o.lastCostJpy >= s.lastCostJpy) continue;
          if (!cheaperAt || o.lastCostJpy < cheaperAt.costJpy) cheaperAt = { vendorName: o.vendorName, costJpy: o.lastCostJpy };
        }
      }
      let v = vendors.get(s.vendorId);
      if (!v) vendors.set(s.vendorId, (v = { vendorId: s.vendorId, vendorName: s.vendorName, items: [] }));
      v.items.push({ ...base, lastCostJpy: s.lastCostJpy, lastCurrency: s.currency, lastDate: s.lastDate, timesBought: s.times, cheaperAt });
    }
  }

  const sorted = [...vendors.values()].sort(
    (a, b) => b.items.length - a.items.length || a.vendorName.localeCompare(b.vendorName, "vi"),
  );
  return unknown.items.length > 0 ? [...sorted, unknown] : sorted;
}

/** Tham số URL để mở form "Đi mua" với cửa hàng và các dòng đã chọn sẵn. */
export function shoppingToPurchaseHref(vendorId: string | null, orderItemIds: readonly string[]): string {
  const p = new URLSearchParams();
  if (vendorId) p.set("vendor", vendorId);
  if (orderItemIds.length > 0) p.set("items", orderItemIds.join(","));
  const q = p.toString();
  return q ? `/purchases/new?${q}` : "/purchases/new";
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Đọc ?vendor= và ?items= (danh sách id, phân cách dấu phẩy); bỏ giá trị không phải UUID. */
export function parsePurchasePreset(sp: { vendor?: string | string[]; items?: string | string[] }): {
  vendorId: string | null;
  orderItemIds: string[];
} {
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
  const vendor = one(sp.vendor).trim();
  const ids = one(sp.items)
    .split(",")
    .map((s) => s.trim())
    .filter((s) => UUID_RE.test(s));
  return { vendorId: UUID_RE.test(vendor) ? vendor : null, orderItemIds: [...new Set(ids)].slice(0, 500) };
}

/**
 * Tổng tiền của các dòng phiếu mua. Giá vốn bị ẩn (thiếu finance.view_cost) ở bất kỳ dòng nào
 * thì trả null: không cộng thiếu thành một con số sai.
 */
export function purchaseTotalJpy(lines: readonly { qty: number; unitCostJpy: number | null }[]): number | null {
  let total = 0;
  for (const l of lines) {
    if (l.unitCostJpy == null) return null;
    total += l.qty * l.unitCostJpy;
  }
  return total;
}
