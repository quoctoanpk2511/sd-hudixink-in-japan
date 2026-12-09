# CURRENT — Công việc đang làm

> Ghi chú tiến độ ngắn, cập nhật sau mỗi phần việc. Kế hoạch đầy đủ: [docs/PLAN.md](docs/PLAN.md) §9.
> Cập nhật lần cuối: 2026-12-09 · nhánh `develop` · commit `7e6a9eb`

## Trạng thái tổng quan

| Giai đoạn | Trạng thái |
|---|---|
| 0 — Nền tảng | ✅ Xong |
| 1 — MVP thay thế Excel | ✅ Xong (đối chiếu Đợt 1 khớp số liệu, có E2E) |
| 2 — Vận hành | 🟡 Đang làm: 2/8 mục |
| 3 — Mở rộng | ⏳ Chưa bắt đầu |

## Giai đoạn 2 — chi tiết

- [x] Công nợ theo khách + VietQR (`/receivables`, sổ chi tiết, nhắc nợ, mã QR)
- [x] Hiệu ứng chuyển trang (skeleton, thanh tiến trình, hiện dần nội dung)
- [ ] **Tiếp theo:** Danh sách đi mua theo người bán cho Admin JP
- [ ] Dán danh sách tự do → tách dòng tự động
- [ ] Khách từ chối báo giá → hàng tồn → chuyển sang khách khác
- [ ] Kanban trạng thái, lịch sử chứng từ
- [ ] Báo cáo theo khách / sản phẩm / tháng, LN ước tính so với thực tế, dashboard
- [ ] Super Admin tạo vai trò mới và gán quyền trên giao diện

## Đang chờ người dùng

- **Tài khoản nhận tiền VietQR:** chủ shop nhập ở Cài đặt, rồi đối chiếu mã BIN ngân hàng (hiện để trống = chưa cấu hình, nút QR chưa dùng được).
- Câu hỏi PLAN §11 đã chốt (§10 #13–#15): Super Admin bật/tắt quyền xem lợi nhuận (Admin VN) và xem giá bán (Admin JP) ở `/admin/roles`, hiện bật cả hai; báo giá không có hạn, chỉ hiện số ngày đã báo.
- Tài khoản nhận tiền **không chặn** app: chỉ nút tạo mã QR báo chưa cấu hình.

## Lịch sử commit gần đây

| Commit | Nội dung |
|---|---|
| `7e6a9eb` | Công nợ khách, mã VietQR, hiệu ứng chuyển trang |
| `a1d8bd2` | E2E Giai đoạn 1, đối chiếu Đợt 1, sửa lỗi trạng thái UI |
| `545ac84` | Ẩn giá vốn tham chiếu của biến thể sau quyền `finance.view_cost` |
| `72af47c` | Siết các guard DB theo review bảo mật |
| `060198c` | Các trang module Giai đoạn 1 |

## Ghi chú cho phiên sau

- Migration mới nhất: `supabase/migrations/20261210000200_price_visibility.sql` (quyền `finance.view_price`, khoá cột giá bán). Thêm file mới, không sửa file đã merge.
- `database.types.ts` được sửa tay cho 2 view mới (`v_order_item_prices`, `v_variant_prices`); chạy lại `npm run db:types` khi có Docker.
- Đăng nhập local cần Docker Desktop + `npx supabase start`.
- Trước khi commit: `npm run verify` phải xanh. E2E (`npm run e2e`) cần `npx supabase start`.
