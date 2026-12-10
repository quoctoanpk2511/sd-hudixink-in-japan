# CURRENT — Công việc đang làm

> Ghi chú tiến độ ngắn, cập nhật sau mỗi phần việc. Kế hoạch đầy đủ: [docs/PLAN.md](docs/PLAN.md) §9.
> Cập nhật lần cuối: 2026-12-10 · nhánh `develop`

## Trạng thái tổng quan

| Giai đoạn | Trạng thái |
|---|---|
| 0 — Nền tảng | ✅ Xong |
| 1 — MVP thay thế Excel | ✅ Xong (đối chiếu Đợt 1 khớp số liệu, có E2E) |
| 2 — Vận hành | ✅ Xong |
| i18n VI/EN | ✅ Xong toàn bộ, gồm cả thông báo lỗi từ DB |
| 3 — Mở rộng | ✅ Xong (link cho khách và phiếu giao hàng / phiếu thu đã bỏ) |
| 4 — Đưa vào dùng thật | 🟡 Xong nhật ký thao tác, sao lưu, hướng dẫn; còn phần triển khai |

## ▶ Làm tiếp từ đây (phiên sau)

1. Triển khai theo [docs/DEPLOY.md](docs/DEPLOY.md): Supabase Cloud, Vercel, tài khoản thật, nhập dữ liệu. `.env.production.local` chưa điền, project chưa `supabase link`, `master` chưa có code app.
2. Thử trên điện thoại thật: quét JAN bằng camera (cần HTTPS), cài app ra màn hình chính.

Quy ước i18n: từ điển tách theo module ở `src/i18n/messages/<module>.ts` (vi + en cùng file). Thêm `raise exception` trong SQL hoặc thông báo zod mới thì thêm bản dịch vào `src/i18n/error-catalog.ts` (test báo nếu thiếu).

## Giai đoạn 2 — chi tiết

- [x] Công nợ theo khách + VietQR (`/receivables`, sổ chi tiết, nhắc nợ, mã QR)
- [x] Hiệu ứng chuyển trang (skeleton, thanh tiến trình, hiện dần nội dung)
- [x] Danh sách đi mua theo người bán (`/purchases/shopping`, gom theo lịch sử mua)
- [x] Dán danh sách tự do → tách dòng, tự khớp SKU (khung "Dán danh sách từ tin nhắn" ở Tạo đơn / Thêm dòng)
- [x] Khách từ chối báo giá → hàng tồn → chuyển sang khách khác (`/stock`)
- [x] Kanban trạng thái (`/orders?tab=board`, kéo-thả chuột + cảm ứng) và luồng chứng từ trên chi tiết đơn
- [x] Báo cáo theo khách / sản phẩm / thương hiệu / danh mục / tháng, lợi nhuận ước tính so với thực tế, số liệu tháng trên Tổng quan
- [x] Super Admin tạo vai trò mới và gán quyền trên giao diện (`/admin/roles`)

## Đang chờ người dùng

- **Tài khoản nhận tiền VietQR:** chủ shop nhập ở Cài đặt, rồi đối chiếu mã BIN ngân hàng. Không chặn app, chỉ nút tạo mã QR báo chưa cấu hình.
- **Cần thử trên điện thoại thật:** quét mã vạch bằng camera, kéo-thả Kanban bằng cảm ứng, cài app (PWA). E2E trên máy tính đã xanh.
- Đã chốt trước đó (PLAN §10 #13–#17): Super Admin bật/tắt quyền xem lợi nhuận (Admin VN) và xem giá bán (Admin JP) ở `/admin/roles`, hiện bật cả hai; báo giá không có hạn, chỉ hiện số ngày đã báo; Admin JP giữ `payment.read`.

## Lịch sử commit gần đây

| Commit | Nội dung |
|---|---|
| (mới nhất) | Kanban, luồng chứng từ, báo cáo sản phẩm / tháng / ước tính–thực tế, số liệu tháng trên Tổng quan |
| `f21e6e3` | Song ngữ toàn bộ giao diện, cảnh báo tiền cọc khi chuyển hàng tồn |
| `be3ca29` | Dịch lỗi DB / form, tách từ điển theo module |
| `0e0c92d` | Nền tảng i18n VI/EN, bảng thuật ngữ SAP, nút đổi ngôn ngữ nhớ theo tài khoản |
| `f031644` | Hàng tồn: chuyển món khách từ chối sang khách khác (RPC `transfer_stock_item`, trạng thái `TRANSFERRED`) |
| `b92c5f1` | Khoá giá mua ¥ ở DB (`v_purchase_item_costs`), màn phiếu mua đọc qua view |
| `acbb10b` | Dán danh sách từ tin nhắn → tách dòng, tự khớp SKU |
| `fb1a0b4` | Danh sách đi mua theo người bán, skeleton vùng nội dung ngay khi bấm link, giá gợi ý cần `finance.view_price` |
| `b336ff6` | Quyền xem giá bán / lợi nhuận bật tắt được, số ngày đã báo giá, thông báo lỗi đăng nhập rõ hơn |
| `7e6a9eb` | Công nợ khách, mã VietQR, hiệu ứng chuyển trang |
| `a1d8bd2` | E2E Giai đoạn 1, đối chiếu Đợt 1, sửa lỗi trạng thái UI |

## Ghi chú kỹ thuật

- Migration mới nhất: `20261213000200_explicit_grants.sql` (bảng / view mới phải tự `grant`, project Supabase mới không cấp sẵn); trước đó `20261213000100_audit_coverage.sql`; trước đó `20261212000200_expiry_fixes.sql`; trước đó `20261212000100_markup_and_expiry.sql`; trước đó `20261211000300_profile_locale.sql`; trước đó `20261211000200_stock_transfer.sql`, `20261211000100_purchase_cost_privacy.sql`. Thêm file mới, không sửa file đã merge.
- Local Supabase đã áp đủ migration (dữ liệu local đã bị `db reset` ngày 2026-12-11 — seed lại từ đầu). Áp migration mới **không mất dữ liệu**: `npx supabase migration up`. **Không** chạy `npx supabase db reset` nếu chưa hỏi chủ dự án; ghi rõ cấm lệnh này khi giao việc cho subagent.
- `database.types.ts` sinh từ DB thật: `npm run db:types` rồi `npx prettier --write src/lib/supabase/database.types.ts`. Tham số tuỳ chọn của RPC là `undefined`, không phải `null`.
- Giá / giá vốn bị khoá cột ở DB, chỉ đọc qua view tự lọc quyền: `v_order_item_prices`, `v_variant_prices`, `v_order_item_suggested_prices`, `v_purchase_item_costs`, `v_variant_vendor_history`.
- Trạng thái `TRANSFERRED` coi như `CANCELLED` ở mọi chỗ tính tiền / đếm dòng (`isGoneStatus()` trong `lib/order-status.ts`).
- Đăng nhập local cần Docker Desktop + `npx supabase start`. Trước khi commit: `npm run verify` phải xanh.
