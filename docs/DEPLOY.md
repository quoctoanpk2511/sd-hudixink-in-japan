# Đưa app lên mạng

Dành cho chủ dự án. Làm lần lượt từ trên xuống; lần đầu mất khoảng một giờ.
App chạy trên **Vercel**, dữ liệu nằm ở **Supabase Cloud**.

> **Đừng bao giờ** chạy `supabase db reset --linked` hoặc `supabase db push --include-seed` với dữ liệu thật.
> Lệnh đầu xoá sạch dữ liệu, lệnh sau tạo các tài khoản demo có mật khẩu ai cũng biết.

## 1. Tạo dự án Supabase

1. Vào supabase.com, tạo project mới. Chọn vùng **Tokyo** hoặc **Singapore**. Lưu mật khẩu database ở nơi an toàn.
2. **Authentication → Sign In / Providers**: tắt **Allow new users to sign up**. Giữ bật đăng nhập bằng Email.
   Cài đặt này ở máy local không tự chuyển lên cloud. Nếu quên tắt, người lạ có thể tự tạo tài khoản (tuy chưa có quyền gì).
3. Cùng chỗ đó, đặt độ dài mật khẩu tối thiểu là **8**.

## 2. Tạo cấu trúc dữ liệu

```bash
npx supabase login
npx supabase link --project-ref <mã-project>   # mã nằm trong địa chỉ trang dashboard
npx supabase db push --dry-run                 # xem trước
npx supabase db push                           # áp dụng
```

Nếu đây là database mới, `--dry-run` phải liệt kê mọi file trong `supabase/migrations/`, từ `20261208000100` trở đi.

## 3. Tạo tài khoản thật

Điền `.env.production.local` (lấy ở **Project Settings → API Keys**, bỏ dấu `#` đầu dòng):

```
NEXT_PUBLIC_SUPABASE_URL=https://<mã-project>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=...
SUPABASE_SECRET_KEY=...
```

Tạo Super Admin trước. Lệnh in ra mật khẩu tạm **một lần duy nhất**:

```bash
npm run user:create:prod -- --email <email> --name "<họ tên>" --role super_admin
```

Các tài khoản còn lại (1 Admin JP, 2 Admin VN) tạo ngay trong app, ở **Quản trị → Người dùng**.

## 4. Đưa app lên Vercel

1. Vercel → **Add New Project** → chọn repo GitHub này. Các mục Build để mặc định.
2. **Production Branch**: chọn nhánh muốn chạy thật. Hiện toàn bộ code nằm ở `develop`; `master` chưa có app. Nên gộp `develop` vào `master` rồi dùng `master`.
3. **Node.js Version**: 24.
4. **Environment Variables**, môi trường Production:

   | Biến | Ghi chú |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | |
   | `SUPABASE_SECRET_KEY` | Đánh dấu **Sensitive**. Cần cho trang Quản trị người dùng. Không thêm `NEXT_PUBLIC_` vào tên |

   Không đặt các biến này cho môi trường **Preview**, để bản thử nghiệm không đụng vào dữ liệu thật.
5. **Functions → Region**: chọn cùng vùng với Supabase (Tokyo `hnd1` hoặc Singapore `sin1`).
6. Deploy. Sau đó vào Supabase **Authentication → URL Configuration**, đặt **Site URL** là địa chỉ app.

## 5. Kiểm tra trước khi dùng thật

- [ ] Đăng nhập được bằng cả 4 tài khoản, và không có tài khoản nào đuôi `@hudixink.local`.
- [ ] **Cài đặt**: tỷ giá, % lợi nhuận, làm tròn, phí đóng gói đúng như mong muốn.
- [ ] **Đơn vị vận chuyển**: đã tạo, và đã chọn đơn vị mặc định ở Cài đặt (thiếu thì giá đề xuất không có cước).
- [ ] **Vai trò & phân quyền**: đúng người thấy đúng thứ (giá vốn, lợi nhuận).
- [ ] Nhập dữ liệu cũ ở **Cài đặt → Nhập dữ liệu từ Excel**.
- [ ] Làm thử một đơn từ đầu đến cuối rồi huỷ: tạo đơn → mua → báo giá → khách đồng ý → gửi → về VN → đã giao → thu tiền.
- [ ] **Trên điện thoại thật:** quét mã vạch, kéo thẻ trên bảng trạng thái, cài app ra màn hình chính.
- [ ] **Sao lưu dữ liệu** ở Cài đặt: tải thử và mở được file.
- [ ] VietQR: nhập tài khoản nhận tiền ở Cài đặt, quét thử bằng app ngân hàng (có thể làm sau).

## 6. Vận hành hằng ngày

### Sao lưu

| Cách | Khi nào | Dùng để |
|---|---|---|
| **Cài đặt → Sao lưu dữ liệu** (file Excel) | Mỗi tuần, và sau khi đóng sổ một chuyến hàng | Xem lại, tra cứu. **Không** khôi phục được thẳng vào app |
| Lệnh bên dưới (file SQL) | Trước mỗi lần cập nhật app | Khôi phục toàn bộ |

```bash
npx supabase db dump --linked -f data/private/backup-schema.sql
npx supabase db dump --linked --data-only --use-copy -f data/private/backup-data.sql
```

`data/private/` không được đưa lên Git. Hai file này có thông tin khách hàng, hãy chép thêm một bản sang nơi riêng tư khác.

Kiểm tra gói Supabase đang dùng có sao lưu tự động không, và có tạm dừng project khi lâu không dùng không.

### Cập nhật phiên bản mới

1. Sao lưu bằng lệnh SQL ở trên.
2. Nếu có migration mới: `npx supabase db push --dry-run`, xem danh sách, rồi `npx supabase db push`. **Làm bước này trước khi deploy code.**
3. Đưa code lên nhánh Production; Vercel tự build.
4. Lỗi sau khi cập nhật: Vercel → **Deployments** → bản trước đó → **Promote to Production**. Cách này chỉ lùi code, không lùi database.

### Có chuyện lạ

- Ai đã sửa gì: **Quản trị → Nhật ký thao tác**.
- Nhân viên nghỉ hoặc mất điện thoại: khoá tài khoản ở **Quản trị → Người dùng**.
- Lộ `SUPABASE_SECRET_KEY`: tạo key mới và xoá key cũ ở Supabase, cập nhật trên Vercel rồi deploy lại.
