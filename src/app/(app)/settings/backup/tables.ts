/**
 * Bảng đưa vào file sao lưu. `columns` ghi rõ khi DB khoá bớt cột (giá, giá vốn): các cột đó lấy từ view v_*.
 * audit_logs không đưa vào (chỉ để tra cứu, phình to nhanh).
 */
export const BACKUP_TABLES: { name: string; key: string[]; columns?: string }[] = [
  { name: "customers", key: ["id"] },
  { name: "customer_addresses", key: ["id"] },
  { name: "vendors", key: ["id"] },
  { name: "carriers", key: ["id"] },
  { name: "categories", key: ["id"] },
  { name: "brands", key: ["id"] },
  { name: "products", key: ["id"] },
  {
    name: "product_variants",
    key: ["id"],
    columns: "id, product_id, variant_sku, label, jan_code, weight_g, is_active, created_at, updated_at",
  },
  { name: "v_variant_prices", key: ["variant_id"] },
  { name: "product_aliases", key: ["id"] },
  { name: "quotations", key: ["id"] },
  { name: "quotation_items", key: ["id"], columns: "id, quotation_id, line_no, requested_text, variant_id, qty, accepted, note" },
  { name: "v_quotation_items", key: ["id"] },
  { name: "sales_orders", key: ["id"] },
  {
    name: "order_items",
    key: ["id"],
    columns:
      "id, sales_order_id, line_no, requested_text, variant_id, qty, status, price_status, quoted_at, quoted_by, accepted_at, accepted_by, accept_note, batch_id, needs_review, review_reason, note, created_at, updated_at, transferred_from_item_id",
  },
  { name: "v_order_item_prices", key: ["order_item_id"] },
  {
    name: "order_item_costs",
    key: ["order_item_id"],
    columns:
      "order_item_id, unit_cost_jpy, currency, fx_rate_jpy_vnd, purchase_date, vendor_id, est_unit_shipping_vnd, est_unit_packing_vnd, markup_pct, unit_shipping_vnd, unit_packing_vnd, unit_other_vnd, shipping_override, updated_at",
  },
  { name: "v_order_item_suggested_prices", key: ["order_item_id"] },
  { name: "order_item_expiries", key: ["order_item_id"] },
  { name: "order_item_history", key: ["id"] },
  { name: "purchases", key: ["id"] },
  { name: "purchase_items", key: ["id"], columns: "id, purchase_id, order_item_id, variant_id, qty" },
  { name: "v_purchase_item_costs", key: ["purchase_item_id"] },
  { name: "batches", key: ["id"] },
  { name: "batch_parcels", key: ["id"] },
  { name: "batch_costs", key: ["id"] },
  { name: "payments", key: ["id"] },
  { name: "payment_allocations", key: ["payment_id", "sales_order_id"] },
  { name: "app_settings", key: ["key"] },
  { name: "app_settings_history", key: ["id"] },
  { name: "profiles", key: ["id"] },
  { name: "roles", key: ["id"] },
  { name: "role_permissions", key: ["role_id", "permission_code"] },
  { name: "user_roles", key: ["user_id", "role_id"] },
];
