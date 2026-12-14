import type { CostCurrency } from "@/lib/cost-currency";

export type VariantHit = {
  variantId: string;
  productId: string;
  sku: string;
  variantSku: string | null;
  productName: string;
  variantLabel: string | null;
  brandName: string | null;
  weightG: number | null;
  /** Giá vốn tham khảo, theo tiền tệ giá mua hiện hành (tên cột giữ _jpy ở DB). */
  refCostJpy: number | null;
  refCostCurrency: CostCurrency;
};

/** Một dòng tách từ danh sách dán vào, kèm gợi ý SKU và SKU tự khớp (nếu không mơ hồ). */
export type PastedMatch = { text: string; qty: number; hits: VariantHit[]; autoVariantId: string | null };

export type PasteResult = { lines: PastedMatch[]; truncated: boolean; matchFailed: boolean };

export type CustomerHit = { id: string; code: string; name: string; phone: string | null };

export type AddressOption = { id: string; label: string; address: string; recipient: string | null; isDefault: boolean };

export type BatchOption = { id: string; code: string; name: string | null };

/** Trạng thái form: kết quả cuối của Server Action (lỗi có thể kèm fieldErrors). */
export type FormResult = { ok: true; message?: string } | { ok: false; error: string; fieldErrors?: Record<string, string> };
