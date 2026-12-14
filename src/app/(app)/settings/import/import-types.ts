import type { ProductStatus } from "./import-plan";

export type ImportMode = "template" | "legacy";

export type PreviewProductRow = {
  row: number;
  name: string;
  variant: string;
  status: ProductStatus;
  reason: string | null;
};

export type PreviewOrder = {
  customer: string;
  owner: string | null;
  isNewCustomer: boolean;
  date: string | null;
  lineCount: number;
  reviewCount: number;
};

export type PreviewLegacyProduct = {
  name: string;
  /** Tên sản phẩm đã khớp trong hệ thống; null = sẽ tạo mới (hoặc bỏ qua nếu không có quyền). */
  matchedName: string | null;
};

export type ImportPreview = {
  mode: ImportMode;
  batchLabel: string | null;
  customersNew: number;
  customersUpdated: number;
  vendorsNew: number;
  vendorsSkipped: number;
  products: PreviewProductRow[];
  newProducts: number;
  newVariants: number;
  duplicateProducts: number;
  customersToCreate: string[];
  orders: PreviewOrder[];
  orderLineCount: number;
  legacyProducts: PreviewLegacyProduct[];
  errors: { sheet: string; row: number; message: string }[];
  notes: string[];
};

export type ImportOutcome = {
  customersCreated: number;
  customersUpdated: number;
  vendorsCreated: number;
  productsCreated: number;
  variantsCreated: number;
  ordersCreated: number;
  linesCreated: number;
  skipped: number;
  errors: string[];
  notes: string[];
};
