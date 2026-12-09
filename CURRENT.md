# CURRENT — Công việc đang làm

> Ghi chú tiến độ ngắn, cập nhật sau mỗi phần việc. Kế hoạch đầy đủ: [docs/PLAN.md](docs/PLAN.md) §9.
> Cập nhật lần cuối: 2026-12-10 · nhánh `develop`

## Trạng thái tổng quan

| Giai đoạn | Trạng thái |
|---|---|
| 0 — Nền tảng | ✅ Xong |
| 1 — MVP thay thế Excel | ✅ Xong (đối chiếu Đợt 1 khớp số liệu, có E2E) |
| 2 — Vận hành | 🟡 Đang làm: 6/8 mục |
| 3 — Mở rộng | ⏳ Chưa bắt đầu |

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

- **Tài khoản nhận tiền VietQR:** chủ shop nhập ở Cài đặt, rồi đối chiếu mã BIN ngân hàng (hiện để trống = chưa cấu hình, nút QR chưa dùng được).
- Câu hỏi PLAN §11 đã chốt (§10 #13–#17; giá gợi ý cần thêm `finance.view_price`; Admin JP giữ `payment.read`): Super Admin bật/tắt quyền xem lợi nhuận (Admin VN) và xem giá bán (Admin JP) ở `/admin/roles`, hiện bật cả hai; báo giá không có hạn, chỉ hiện số ngày đã báo.
- Tài khoản nhận tiền **không chặn** app: chỉ nút tạo mã QR báo chưa cấu hình.

## Lịch sử commit gần đây

| Commit | Nội dung |
|---|---|
| _(commit này)_ | Nền tảng i18n VI/EN, bảng thuật ngữ SAP, nút đổi ngôn ngữ nhớ theo tài khoản |
| `f031644` | Hàng tồn: chuyển món khách từ chối sang khách khác (RPC `transfer_stock_item`, trạng thái `TRANSFERRED`) |
| `b92c5f1` | Khoá giá mua ¥ ở DB (`v_purchase_item_costs`), màn phiếu mua đọc qua view |
| `acbb10b` | Dán danh sách từ tin nhắn → tách dòng, tự khớp SKU |
| `fb1a0b4` | Danh sách đi mua theo người bán, skeleton vùng nội dung ngay khi bấm link, giá gợi ý cần `finance.view_price` |
| `b336ff6` | Quyền xem giá bán / lợi nhuận bật tắt được, số ngày đã báo giá, thông báo lỗi đăng nhập rõ hơn |
| `7e6a9eb` | Công nợ khách, mã VietQR, hiệu ứng chuyển trang |
| `a1d8bd2` | E2E Giai đoạn 1, đối chiếu Đợt 1, sửa lỗi trạng thái UI |
| `545ac84` | Ẩn giá vốn tham chiếu của biến thể sau quyền `finance.view_cost` |
| `72af47c` | Siết các guard DB theo review bảo mật |
| `060198c` | Các trang module Giai đoạn 1 |

## Ghi chú cho phiên sau

- **i18n VI/EN đang làm** (thuật ngữ SAP, `docs/GLOSSARY.md` đã duyệt). Xong: lõi `src/i18n/`, nút đổi ngôn ngữ (góc sidebar / bảng "Tất cả mục" mobile / trang đăng nhập), lưu theo tài khoản (`profiles.locale`, RPC `set_my_locale`), menu, vai trò, trang đăng nhập. Màn chưa chuyển vẫn hiện tiếng Việt cũ. Tiếp: trạng thái + Đơn hàng → Báo giá → Mua hàng → Đợt → Thanh toán/Công nợ → Danh mục → Báo cáo → Cài đặt → lỗi DB.
- `database.types.ts` đã sinh lại từ DB thật (Docker chạy được), không còn sửa tay.

- Migration mới nhất: `supabase/migrations/20261211000300_profile_locale.sql` (ngôn ngữ theo tài khoản); trước đó `20261211000200_stock_transfer.sql`; `20261211000100_purchase_cost_privacy.sql` (khoá cột `purchase_items.unit_cost_jpy`, view `v_purchase_item_costs`); trước đó `20261210000400_shopping_history.sql`; `20261210000300_suggested_price_visibility.sql` (khoá cột giá gợi ý); trước đó `20261210000200_price_visibility.sql` (quyền `finance.view_price`, khoá cột giá bán). Thêm file mới, không sửa file đã merge.
- `database.types.ts` được sửa tay cho 4 view mới (`v_order_item_prices`, `v_variant_prices`, `v_order_item_suggested_prices`, `v_variant_vendor_history`, `v_purchase_item_costs`); chạy lại `npm run db:types` khi có Docker.
- Đăng nhập local cần Docker Desktop + `npx supabase start`.
- Trước khi commit: `npm run verify` phải xanh. E2E (`npm run e2e`) cần `npx supabase start`.
