# CURRENT — Công việc đang làm

> Ghi chú tiến độ ngắn, cập nhật sau mỗi phần việc. Kế hoạch đầy đủ: [docs/PLAN.md](docs/PLAN.md) §9.
> Cập nhật lần cuối: 2026-12-11 · nhánh `develop` · commit mới nhất `0e0c92d`

## Trạng thái tổng quan

| Giai đoạn | Trạng thái |
|---|---|
| 0 — Nền tảng | ✅ Xong |
| 1 — MVP thay thế Excel | ✅ Xong (đối chiếu Đợt 1 khớp số liệu, có E2E) |
| 2 — Vận hành | 🟡 Đang làm: 6/8 mục |
| i18n VI/EN | 🟡 Đang làm: nền tảng xong, còn chuyển từng module |
| 3 — Mở rộng | ⏳ Chưa bắt đầu |

## ▶ Làm tiếp từ đây (phiên sau)

**Việc đang dở: i18n VI/EN.** Quy ước (đã ghi trong CLAUDE.md): mọi chữ hiển thị mới / được sửa đi qua từ điển `src/i18n/messages/{vi,en}.ts`; thuật ngữ theo [docs/GLOSSARY.md](docs/GLOSSARY.md) (đã duyệt 2026-12-11, EN = SAP).

Đã xong (`0e0c92d`):
- Lõi `src/i18n/`: `config.ts`, `translate.ts` (t() có `{biến}`), `server.ts` (`getT()`, `getLocale()` — đọc cookie, phải nằm trong `<Suspense>`), `client.tsx` (`I18nProvider`, `useT()`, `useLocale()`), `locale-boundary.tsx`, `actions.ts` (`setLocaleAction`).
- Vùng nội dung trang đã bọc `LocaleBoundary` trong `app-shell.tsx` → Client Component trong trang dùng `useT()` được ngay.
- Ngôn ngữ nhớ theo tài khoản: `profiles.locale` + RPC `set_my_locale`; đăng nhập thì ghi cookie `hdx_locale` từ hồ sơ.
- Nút `VI`/`EN` gọn: góc trên sidebar (desktop), bảng "Tất cả mục" (mobile), thẻ đăng nhập.
- Đã dịch: menu, tên vai trò, aria của khung app, trang đăng nhập + lỗi đăng nhập (dạng mã lỗi).

Cách chuyển một màn (mẫu):
1. Thêm khoá vào `vi.ts` (gom theo module, ví dụ `orders: {...}`) rồi `en.ts` (kiểu bắt buộc đủ khoá; test `src/i18n/i18n.test.ts` kiểm tra khoá + biến khớp nhau).
2. Server Component: `const t = await getT()`; Client Component: `const t = useT()`. Tiêu đề tab: `generateMetadata` dùng `getT()`.
3. Nhãn trạng thái: dùng `t(\`itemStatus.${code}\`)`, `t(\`priceStatus.${code}\`)` thay cho `ITEM_STATUS_LABEL` / `PRICE_STATUS_LABEL`.
4. Màn danh mục đang lấy tiêu đề qua `getNavItem()` (`products/_lib/nav-item.ts`) — tạm trả nhãn VI; khi chuyển màn thì dùng `t(\`nav.${labelKey}\`)`.
5. E2E bấm theo chữ (`e2e/*.spec.ts`) phải sửa theo thuật ngữ mới.

Thứ tự còn lại (mỗi mục một commit):
- [ ] Nhãn trạng thái dùng chung (badges, `order-status.ts`, lịch sử) + **Đơn hàng** (`/orders`, tạo đơn, chi tiết, dán danh sách)
- [ ] Báo giá (`/quotes`) + nội dung sao chép báo giá (`lib/quote-text.ts`)
- [ ] Mua hàng (`/purchases`, danh sách cần mua) + Hàng tồn (`/stock`)
- [ ] Chuyến hàng (`/batches`, file Excel xuất)
- [ ] Thu tiền / Công nợ (`/payments`, `/receivables`, VietQR)
- [ ] Danh mục: sản phẩm, khách hàng, nhà cung cấp, vận chuyển
- [ ] Tổng quan (dashboard), Báo cáo, Cài đặt, Người dùng / Vai trò
- [ ] Thông báo lỗi chung (`lib/action-result.ts`, zod messages trong `lib/schemas`)
- [ ] ~280 thông báo lỗi từ DB (`raise exception` tiếng Việt): cần phương án mã lỗi → hỏi người dùng trước khi làm

Sau i18n: quay lại Giai đoạn 2 (Kanban trạng thái + lịch sử chứng từ; báo cáo theo khách / sản phẩm / tháng).

## Giai đoạn 2 — chi tiết

- [x] Công nợ theo khách + VietQR (`/receivables`, sổ chi tiết, nhắc nợ, mã QR)
- [x] Hiệu ứng chuyển trang (skeleton, thanh tiến trình, hiện dần nội dung)
- [x] Danh sách đi mua theo người bán (`/purchases/shopping`, gom theo lịch sử mua)
- [x] Dán danh sách tự do → tách dòng, tự khớp SKU (khung "Dán danh sách từ tin nhắn" ở Tạo đơn / Thêm dòng)
- [x] Khách từ chối báo giá → hàng tồn → chuyển sang khách khác (`/stock`)
- [ ] Kanban trạng thái, lịch sử chứng từ
- [ ] Báo cáo theo khách / sản phẩm / tháng, LN ước tính so với thực tế, dashboard
- [x] Super Admin tạo vai trò mới và gán quyền trên giao diện (`/admin/roles`)

## Đang chờ người dùng

- **Hỏi:** đơn cũ tự thành "Đã huỷ" khi mọi món đã chuyển sang khách khác; nếu đơn đó có tiền cọc thì tiền cọc nằm lại trên đơn đã huỷ, chưa có cảnh báo. Giữ nguyên hay thêm cảnh báo trong hộp thoại chuyển hàng?
- **Tài khoản nhận tiền VietQR:** chủ shop nhập ở Cài đặt, rồi đối chiếu mã BIN ngân hàng. Không chặn app, chỉ nút tạo mã QR báo chưa cấu hình.
- **Chưa thử trên trình duyệt thật:** màn Hàng tồn, nút đổi ngôn ngữ, trang đăng nhập song ngữ, dán danh sách. E2E (`npm run e2e`) chưa chạy sau các thay đổi này (selector menu đã sửa theo tên mới).
- Đã chốt trước đó (PLAN §10 #13–#17): Super Admin bật/tắt quyền xem lợi nhuận (Admin VN) và xem giá bán (Admin JP) ở `/admin/roles`, hiện bật cả hai; báo giá không có hạn, chỉ hiện số ngày đã báo; Admin JP giữ `payment.read`.

## Lịch sử commit gần đây

| Commit | Nội dung |
|---|---|
| `0e0c92d` | Nền tảng i18n VI/EN, bảng thuật ngữ SAP, nút đổi ngôn ngữ nhớ theo tài khoản |
| `f031644` | Hàng tồn: chuyển món khách từ chối sang khách khác (RPC `transfer_stock_item`, trạng thái `TRANSFERRED`) |
| `b92c5f1` | Khoá giá mua ¥ ở DB (`v_purchase_item_costs`), màn phiếu mua đọc qua view |
| `acbb10b` | Dán danh sách từ tin nhắn → tách dòng, tự khớp SKU |
| `fb1a0b4` | Danh sách đi mua theo người bán, skeleton vùng nội dung ngay khi bấm link, giá gợi ý cần `finance.view_price` |
| `b336ff6` | Quyền xem giá bán / lợi nhuận bật tắt được, số ngày đã báo giá, thông báo lỗi đăng nhập rõ hơn |
| `7e6a9eb` | Công nợ khách, mã VietQR, hiệu ứng chuyển trang |
| `a1d8bd2` | E2E Giai đoạn 1, đối chiếu Đợt 1, sửa lỗi trạng thái UI |

## Ghi chú kỹ thuật

- Migration mới nhất: `20261211000300_profile_locale.sql`; trước đó `20261211000200_stock_transfer.sql`, `20261211000100_purchase_cost_privacy.sql`. Thêm file mới, không sửa file đã merge.
- Local Supabase đã áp đủ migration (dữ liệu local đã bị `db reset` ngày 2026-12-11 — seed lại từ đầu). Áp migration mới **không mất dữ liệu**: `npx supabase migration up`. **Không** chạy `npx supabase db reset` nếu chưa hỏi chủ dự án; ghi rõ cấm lệnh này khi giao việc cho subagent.
- `database.types.ts` sinh từ DB thật: `npm run db:types` rồi `npx prettier --write src/lib/supabase/database.types.ts`. Tham số tuỳ chọn của RPC là `undefined`, không phải `null`.
- Giá / giá vốn bị khoá cột ở DB, chỉ đọc qua view tự lọc quyền: `v_order_item_prices`, `v_variant_prices`, `v_order_item_suggested_prices`, `v_purchase_item_costs`, `v_variant_vendor_history`.
- Trạng thái `TRANSFERRED` coi như `CANCELLED` ở mọi chỗ tính tiền / đếm dòng (`isGoneStatus()` trong `lib/order-status.ts`).
- Đăng nhập local cần Docker Desktop + `npx supabase start`. Trước khi commit: `npm run verify` phải xanh.
