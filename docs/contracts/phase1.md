# Hợp đồng Giai đoạn 1 (MVP thay thế Excel)

Tài liệu nội bộ cho các agent cùng làm Giai đoạn 1. Nguồn nghiệp vụ: `docs/PLAN.md` (§3, §4, §5, §7).
Ai đổi hợp đồng thì báo Orchestrator trước; không tự đổi tên hàm / cột đã ghi ở đây.

## 0. Quyết định mới của chủ hệ thống (2026-12-08)

1. **Quyền xem cấu hình được trên UI**: Super Admin bật/tắt từng quyền cho từng vai trò (ma trận vai trò × quyền, `role.manage`). Mặc định theo PLAN §7.3, **nhưng tạm thời** `admin_jp` và `admin_vn` được cấp thêm mọi quyền *xem*: `finance.view_cost`, `finance.view_profit`, `report.revenue`, `report.profit`, `payment.read`, `customer.read`, `order.read`, `product.read`. Quyền *ghi* giữ nguyên PLAN.
2. Báo giá chưa phản hồi: nhắc sau `quote_reminder_days` (mặc định 3) ngày, **không** tự chuyển REJECTED.
3. Dữ liệu Đợt 1: chủ hệ thống tự nhập lại. Không thêm cột giá vốn VND. Bộ đọc báo cáo cũ chỉ nhập **khách hàng, sản phẩm, dòng đơn** (lời khách, SL, ghi chú "XÁC NHẬN" → `needs_review`), không nhập giá vốn / giá bán.
4. Excel: dùng `exceljs` (PLAN §8).

## 1. Database (db-engineer) — migration mới `supabase/migrations/20261209000100_phase1_workflows.sql`

Quy ước chung: mọi RPC `language plpgsql`, `security invoker` (để RLS + guard trigger áp dụng) trừ khi ghi rõ `definer`; `set search_path = ''`; kiểm tra quyền bằng `public.require_permission(...)`; lỗi nghiệp vụ `raise exception` tiếng Việt; `revoke ... from public, anon; grant ... to authenticated, service_role`. Tham số JSON là `jsonb` mảng object, khoá snake_case.

### 1.1 Quyền
- Cấp thêm quyền xem tạm thời (mục 0.1) bằng `insert ... on conflict do nothing`.

### 1.2 State machine dòng đơn (bổ sung `guard_order_item`, `create or replace`)
Chuyển hợp lệ (ngoài ra mọi bước trước `SHIPPED` → `CANCELLED`):
```
WISHLIST → CONFIRMED
CONFIRMED → WISHLIST | PURCHASED | OUT_OF_STOCK
OUT_OF_STOCK → CONFIRMED
PURCHASED → PACKED | OUT_OF_STOCK
PACKED → PURCHASED | SHIPPED
SHIPPED → ARRIVED_VN
ARRIVED_VN → DELIVERED
DELIVERED → COMPLETED | RETURNED
```
Điều kiện: `PURCHASED` cần `order_item_costs.unit_cost_jpy` và `fx_rate_jpy_vnd`; `PACKED` cần `batch_id`; `SHIPPED` cần đợt có `carrier_id` và `tracking_no`; `DELIVERED` cần `price_status = 'ACCEPTED'` (đã có constraint). Ngữ cảnh tin cậy (`auth.uid() is null`) bỏ qua như cũ.

### 1.3 RPC
| Hàm | Trả về | Việc làm |
|---|---|---|
| `search_variants(p_query text, p_limit int default 10)` | table(`variant_id uuid, product_id uuid, sku text, variant_sku text, product_name text, variant_label text, brand_name text, weight_g int, ref_cost_jpy numeric, score real`) | Tìm gần đúng (pg_trgm, không phân biệt dấu nếu làm được) theo tên SP, bí danh, thương hiệu, SKU; chỉ biến thể `is_active`. `ref_cost_jpy` NULL nếu thiếu `finance.view_cost`. |
| `create_sales_order(p_customer_id uuid, p_address_id uuid, p_order_date date, p_channel text, p_deposit_pct numeric, p_note text, p_items jsonb)` | uuid | `p_deposit_pct` NULL → mặc định. `p_items`: `[{requested_text, variant_id?, qty, note?}]`. `line_no` tự tăng. Dòng có `variant_id` → `CONFIRMED`, không có → `WISHLIST` + `needs_review = true`, `review_reason = 'Chưa khớp sản phẩm'`. |
| `add_order_items(p_order_id uuid, p_items jsonb)` | int (số dòng) | Như trên cho đơn có sẵn (`order.update`). |
| `set_order_items_status(p_item_ids uuid[], p_status text, p_note text default null)` | int | Đổi hàng loạt; ghi `note` vào `order_item_history` của bước đổi status. `CANCELLED`/`RETURNED` bắt buộc `p_note`. Sau đó gọi `refresh_order_status`. |
| `create_purchase(p_vendor_id uuid, p_purchase_date date, p_note text, p_items jsonb)` | uuid | `p_items`: `[{order_item_id, qty, unit_cost_jpy}]`. Tạo phiếu (tỷ giá hiện hành), `purchase_items`; upsert `order_item_costs` (snapshot `unit_cost_jpy`, `fx_rate_jpy_vnd`, `purchase_date`, `vendor_id`; ước tính `est_unit_shipping_vnd` = weight_g/1000 × rate carrier mặc định (quy JPY theo tỷ giá nếu carrier tính JPY; NULL nếu thiếu dữ liệu), `est_unit_packing_vnd` = cài đặt, `markup_pct` = khách → SP → mặc định, `suggested_unit_price_vnd` theo §3.8 — **khớp `suggestedPrice()` trong `src/lib/finance.ts`**); dòng → `PURCHASED`; cập nhật `product_variants.ref_cost_jpy`. |
| `cancel_purchase(p_purchase_id uuid, p_reason text)` | void | `status = 'CANCELLED'`; dòng đơn còn `PURCHASED` quay về `CONFIRMED` (chưa báo giá thì xoá snapshot giá vốn). |
| `quote_order_items(p_items jsonb)` | int | `[{order_item_id, unit_price_vnd}]` → đặt giá + `QUOTED`. Cho phép báo giá lại dòng `QUOTED`/`REJECTED`. |
| `respond_quote(p_item_ids uuid[], p_accepted boolean, p_note text default null)` | int | `QUOTED` → `ACCEPTED`/`REJECTED`, ghi `accept_note`. Khi ACCEPTED cập nhật `product_variants.last_price_vnd`. |
| `assign_items_to_batch(p_item_ids uuid[], p_batch_id uuid)` | int | `p_batch_id` NULL = gỡ khỏi đợt. Đợt `CLOSED`/`CANCELLED` → lỗi. |
| `create_batch(p_name text, p_carrier_id uuid, p_note text)` | uuid | Sao `weight_basis`, `volumetric_divisor`, `rate_per_kg`, `rate_currency`, `min_fee` từ carrier; `allocation_method` từ cài đặt. |
| `recalculate_batch(p_batch_id uuid)` | void | Tính cân tính cước, `shipping_calculated_vnd` (JPY → VND theo tỷ giá hiện hành, snapshot `batches.fx_rate_jpy_vnd`); phân bổ `shipping_actual_vnd` (thiếu → không phân bổ, để NULL), chi phí `packing` → `unit_packing_vnd`, `customs`+`other` → `unit_other_vnd` theo `allocation_method` (by_weight: weight_g × qty, thiếu cân → lỗi rõ ràng; by_qty; manual: không đụng dòng `shipping_override`). Phân bổ theo phương pháp phần dư lớn nhất như `allocateCost()`; đơn giá/đv = round(phần dòng / qty). Không có chi phí packing → `unit_packing_vnd = 0`. |
| `set_item_actual_costs(p_order_item_id uuid, p_unit_shipping_vnd numeric, p_unit_packing_vnd numeric)` | void | Nhập tay, đặt `shipping_override = true`. |
| `close_batch(p_batch_id uuid)` | void | Cần `batch.close`; sau khi `CLOSED` thì batch, parcels, costs và chi phí thực tế các dòng thuộc đợt không sửa được (guard trigger). |
| `record_payment(p_customer_id uuid, p_amount_vnd numeric, p_kind text, p_method text, p_paid_at timestamptz, p_reference text, p_note text, p_allocations jsonb)` | uuid | `p_allocations`: `[{sales_order_id, amount_vnd}]`, tổng ≤ amount; đơn phải của khách đó. Sau đó `refresh_order_status` cho các đơn liên quan. |
| `cancel_payment(p_payment_id uuid, p_reason text)` | void | `status = 'CANCELLED'`. |
| `refresh_order_status(p_order_id uuid)` | void | `definer`. Mọi dòng chưa huỷ đã `DELIVERED`/`COMPLETED` và đơn đã thanh toán đủ (Σ phân bổ thanh toán POSTED, refund trừ đi ≥ Σ qty × giá dòng ACCEPTED) → dòng `COMPLETED`, đơn `COMPLETED`. Mọi dòng `CANCELLED` → đơn `CANCELLED`. |
| `admin_list_users()` | table(`id uuid, email text, full_name text, region text, is_active boolean, role_codes text[], last_sign_in_at timestamptz`) | `definer`, cần `user.manage` (đọc `auth.users`). |

### 1.4 View (đều `security_invoker = true`)
- `v_order_item_details`: mọi cột của `v_order_item_financials` + `product_name`, `variant_label`, `variant_sku`, `brand_name`, `weight_g`, `customer_name`, `batch_code`, `vendor_name`, `est_unit_shipping_vnd`, `est_unit_packing_vnd`, `markup_pct`, `quoted_at`, `accepted_at`, `accept_note`, `order_date`, `note`.
- `v_quote_queue`: dòng chưa huỷ, đã có giá vốn (`PURCHASED` trở đi), `price_status in ('NOT_PRICED','REJECTED')`, kèm `days_since_purchase`.
- `v_quote_waiting`: dòng `QUOTED`, kèm `days_waiting`, `is_overdue` (≥ `quote_reminder_days`).
- `v_customer_balance`: `customer_id, code, name, ordered_vnd` (Σ dòng ACCEPTED chưa huỷ), `delivered_vnd` (Σ dòng ACCEPTED đã DELIVERED/COMPLETED), `paid_vnd` (deposit + payment − refund, POSTED), `balance_vnd = delivered_vnd − paid_vnd`, `order_count`.
- `v_data_quality`: dòng chưa huỷ/không REJECTED thiếu dữ liệu, với `issues text[]` trong: `no_variant`, `no_cost`, `no_price`, `not_accepted`, `no_actual_shipping`, `no_actual_packing`, `needs_review`.
- `v_batch_summary`: giữ nguyên, thêm nếu cần `chargeable_weight_kg`.

### 1.5 db-check
Thêm kịch bản cho từng RPC, mỗi luật chuyển trạng thái chính, guard đợt CLOSED, RLS quyền mới, và **một kịch bản tái hiện số liệu Đợt 1** (§5) bằng dữ liệu nhập qua RPC.

## 2. Lib dùng chung (backend-engineer) — `src/lib/**`

| File | Export |
|---|---|
| `src/lib/order-status.ts` | `ITEM_STATUSES`, `PRICE_STATUSES`, `ITEM_STATUS_LABEL`, `PRICE_STATUS_LABEL`, `ITEM_STATUS_TONE` (`"neutral" \| "ai" \| "shu" \| "matcha" \| "yamabuki"`), `ITEM_TRANSITIONS` (khớp §1.2), `STATUS_PERMISSION` (trạng thái đích → quyền), `allowedNextStatuses(status, permissions)` |
| `src/lib/action-result.ts` | `type ActionResult<T = void> = { ok: true; data: T; message?: string } \| { ok: false; error: string; fieldErrors?: Record<string, string> }`, `toActionError(e: unknown): string` (map mã PG 42501 / P0001 / 23xxx sang tiếng Việt), `runAction(fn)` bọc try/catch |
| `src/lib/schemas/*.ts` | zod schema cho mọi form / RPC ở §1.3 (một file theo module: `product.ts`, `customer.ts`, `vendor.ts`, `carrier.ts`, `order.ts`, `purchase.ts`, `quote.ts`, `batch.ts`, `payment.ts`, `settings.ts`, `user.ts`). Tiền là số nguyên ≥ 0; chuỗi trim; chuỗi rỗng → null. |
| `src/lib/quote-text.ts` | `buildQuoteMessage({ customerName, soNumber, lines: { name, qty, unitPriceVnd }[] }): string` theo mẫu PLAN §3.8 |
| `src/lib/excel/template.ts` | `buildImportTemplate(): Promise<ArrayBuffer>` — workbook 2 sheet `San_pham`, `Don_hang` có tiêu đề + 1 dòng ví dụ |
| `src/lib/excel/parse-import.ts` | `parseImportWorkbook(buf: ArrayBuffer): Promise<ImportParseResult>` với `products: ImportProductRow[]`, `orders: ImportOrderRow[]`, `errors: { sheet, row, message }[]` |
| `src/lib/excel/parse-legacy-report.ts` | `parseLegacyBatchReport(buf): Promise<LegacyReportResult>` đọc bố cục sheet "Báo Cáo Đợt N" (hàng tiêu đề có "STT", "Khách hàng", "Sản phẩm khách đặt", "SL", "Sản phẩm đối chiếu trong bảng giá", "Đối chiếu / ghi chú"): `{ batchLabel, lines: { customerName, requestedText, qty, matchedProductName \| null, note \| null, needsReview }[] }` |
| `src/lib/excel/export-batch-report.ts` | `buildBatchReportWorkbook(input: { batch: {...}, summary: {...}, lines: [...] }): Promise<ArrayBuffer>` giữ bố cục báo cáo cũ, tiền VND đầy đủ |
| `src/lib/supabase/admin.ts` | `createAdminClient()` dùng `SUPABASE_SECRET_KEY`, `import "server-only"` — chỉ cho tạo user trong Server Action |
| `src/lib/finance.ts` | Sửa `PriceStatus` cho khớp DB (`NOT_PRICED`). Không đổi công thức. |

## 3. UI dùng chung (frontend-engineer) — `src/components/**`, `globals.css`

`src/components/ui`: `table.tsx` (Table, THead, TRow, TCell… cuộn ngang trên mobile), `select.tsx` (native), `textarea.tsx`, `checkbox.tsx`, `dialog.tsx` (dựa trên `<dialog>`, client), `tabs.tsx` (link-based, server-friendly), `field.tsx` (label + control + lỗi + gợi ý), `money-input.tsx` (VND có ngăn nghìn, client), `submit-button.tsx` (`useFormStatus`, client), `alert.tsx`, `stat-card.tsx`, `status-badge.tsx` (`tone` theo `ITEM_STATUS_TONE`), `toast.tsx` hoặc `form-message.tsx`.
`src/components/data`: `search-box.tsx` (đẩy `?q=` lên URL, client), `pagination.tsx`, `filter-chips.tsx`, `data-list.tsx` (bảng trên desktop / thẻ trên mobile), `bulk-action-bar.tsx` (chọn nhiều dòng, client), `copy-button.tsx`.

## 4. Module (đợt 2) — mỗi gói sở hữu thư mục `src/app/(app)/<module>/**` gồm cả `actions.ts`

Server Action: `"use server"`, `requirePermission(...)` lại, `zod` parse, gọi RPC / bảng, trả `ActionResult`, `revalidatePath`. Đọc dữ liệu trong Server Component con bọc `<Suspense>`.
