# Đưa app lên mạng

Dành cho chủ dự án. Làm lần lượt từ trên xuống; lần đầu mất khoảng một giờ.
App chạy trên **Vercel**, dữ liệu nằm ở **Supabase**. Tên nút có thể khác đôi chút vì hai trang này hay đổi giao diện.

> **Không bao giờ** chạy với dữ liệu thật:
> - `supabase db reset --remote`: xoá sạch dữ liệu.
> - `supabase db push --remote --include-seed`: tạo tài khoản demo có mật khẩu ai cũng biết.

## Chi phí

| | Gói miễn phí | Gói trả tiền |
|---|---|---|
| **Supabase** | Không có sao lưu tự động; **tự tạm dừng sau 1 tuần không ai dùng** | Pro, từ 25 USD/tháng: sao lưu hằng ngày, giữ 7 ngày, không tạm dừng |
| **Vercel** | Hobby: điều khoản **chỉ cho dùng cá nhân, phi thương mại** | Pro, 20 USD/tháng cho mỗi người phát triển |

Chạy thử thì gói miễn phí là đủ. Bán hàng thật thì theo điều khoản cần Vercel Pro, và nên dùng Supabase Pro để có sao lưu. (Giá xem ngày 2026-12-10.)

---

## Phần A — Supabase

### A1. Tạo project

1. Vào <https://supabase.com/dashboard>, đăng nhập (dùng GitHub cho nhanh). Lần đầu thì tạo một organization.
2. Bấm **New project** và điền:
   - **Project name**: `hudixink`
   - **Database password**: bấm **Generate a password** rồi **lưu lại ngay** vào trình quản lý mật khẩu.
   - **Region**: **Northeast Asia (Tokyo)**. Nếu chỉ thấy **Asia-Pacific** thì chọn mục đó.
   - Các mục khác để mặc định.
3. Bấm **Create new project**, đợi vài phút.
4. Ghi lại **mã project**: 20 chữ cái trong địa chỉ trang, `supabase.com/dashboard/project/`**`abcdefghijklmnopqrst`**.

### A2. Tắt đăng ký công khai

Cài đặt này ở máy không tự chuyển lên cloud. Nếu quên tắt, người lạ có thể tự tạo tài khoản (dù chưa có quyền gì).

1. Menu trái → **Authentication** → **Sign In / Providers**.
2. Tắt **Allow new users to sign up** → **Save changes**.
3. Bấm vào **Email**: giữ bật, đặt độ dài mật khẩu tối thiểu là **8** → **Save**.
4. Cũng trong **Email**: bật tuỳ chọn **bắt nhập mật khẩu hiện tại khi đổi mật khẩu** (tên gần giống *Require current password when updating*) → **Save**. Nhờ vậy, ai lấy được phiên đăng nhập cũng không đổi được mật khẩu nếu không biết mật khẩu cũ. "Quên mật khẩu" vẫn dùng được vì đăng nhập bằng mã một lần được miễn.

### A3. Tạo cấu trúc dữ liệu

Mở terminal ở thư mục dự án (VS Code: menu **Terminal → New Terminal**), chạy từng dòng:

```bash
npx supabase login                         # mở trình duyệt để xác nhận
npx supabase link <mã-project>             # nếu hỏi mật khẩu: dùng Database password ở A1
npx supabase db push --remote --dry-run    # chỉ xem trước, chưa thay đổi gì
```

Danh sách phải bắt đầu từ `20261208000100_foundation.sql` và kết thúc ở file mới nhất trong `supabase/migrations/`. Đúng rồi thì chạy thật:

```bash
npx supabase db push --remote              # hỏi xác nhận: gõ y
npx supabase migration list --remote       # kiểm tra: hai cột phải khớp nhau
```

Phải có `--remote`. Thiếu nó, lệnh chỉ chạy trên database trong máy.

### A4. Lấy địa chỉ và khoá

| Cần lấy | Ở đâu | Dạng |
|---|---|---|
| Project URL | Nút **Connect** ở đầu trang | `https://<mã-project>.supabase.co` |
| Publishable key | **Settings → API Keys** | `sb_publishable_…` |
| Secret key | **Settings → API Keys** | `sb_secret_…` |

**Secret key bỏ qua mọi phân quyền.** Không gửi qua Zalo, không dán vào chat, không đưa lên Git.
Không dùng khoá cũ `anon` / `service_role` (dạng `eyJ…`), Supabase sắp bỏ.

Mở file `.env.production.local` trong thư mục dự án, bỏ dấu `#` ở ba dòng và điền:

```
NEXT_PUBLIC_SUPABASE_URL=https://<mã-project>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
SUPABASE_SECRET_KEY=sb_secret_...
```

### A5. Tạo tài khoản Super Admin

```bash
npm run user:create:prod -- --email <email-của-bạn> --name "<họ tên>" --role super_admin
```

Mật khẩu tạm hiện ra **một lần duy nhất**, hãy chép lại. Các tài khoản khác tạo trong app ở Phần C.

---

## Phần B — Vercel

### B1. Gộp code vào `master`

App đang ở nhánh `develop`, còn `master` chưa có app. Vercel mặc định chạy `master`, nên phải gộp `develop` vào `master` trước.

### B2. Tạo project

1. Vào <https://vercel.com>, chọn **Sign Up → Continue with GitHub**, dùng đúng tài khoản GitHub chứa code.
2. **Add New… → Project**. Không thấy repo thì bấm **Adjust GitHub App Permissions** và cho phép `sd-hudixink-in-japan`.
3. Bấm **Import** ở dòng `sd-hudixink-in-japan`. **Framework Preset** phải là **Next.js**; các mục build để mặc định.
4. **Khoan bấm Deploy.** Mở **Environment Variables** và thêm ba biến, lấy từ A4:

   | Key | Loại |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | Config |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Config |
   | `SUPABASE_SECRET_KEY` | **Secret** |

   Chỉ chọn môi trường **Production**, bỏ **Preview** và **Development**, để bản thử nghiệm không đụng dữ liệu thật.
   Không thêm `NEXT_PUBLIC_` vào trước `SUPABASE_SECRET_KEY`: làm vậy là lộ khoá ra trình duyệt.
5. Bấm **Deploy**, đợi vài phút. Xong sẽ có địa chỉ dạng `https://….vercel.app`.

### B3. Chỉnh vùng máy chủ

Mặc định app chạy ở Mỹ, rất chậm khi dữ liệu ở Tokyo.

1. Trong project: **Settings → Functions → Function Regions**.
2. Bỏ **Washington, D.C. (iad1)**, chọn **Tokyo (hnd1)** → **Save**.
3. **Deployments** → bản mới nhất → nút **…** → **Redeploy**. Không deploy lại thì chưa có tác dụng.

### B4. Báo địa chỉ app cho Supabase

Supabase → **Authentication → URL Configuration** → **Site URL**: dán địa chỉ Vercel → **Save**.

---

## Phần C — Kiểm tra trước khi dùng thật

- [ ] Đăng nhập được bằng Super Admin.
- [ ] **Người dùng**: tạo 1 Admin JP và 2 Admin VN.
- [ ] **Vai trò & phân quyền**: đúng người thấy đúng thứ (giá vốn, lợi nhuận).
- [ ] **Cài đặt**: tỷ giá, % lợi nhuận, làm tròn, phí đóng gói.
- [ ] **Đơn vị vận chuyển**: đã tạo, và đã chọn làm mặc định ở Cài đặt (thiếu thì giá đề xuất không có cước).
- [ ] Nhập dữ liệu cũ ở **Cài đặt → Nhập dữ liệu từ Excel**.
- [ ] Làm thử một đơn: báo giá → khách đồng ý, tạo đơn bán → đơn mua → chuyến hàng → về VN → giao hàng → thu tiền.
- [ ] **Trên điện thoại thật:** quét mã vạch, kéo thẻ trên bảng trạng thái, cài app ra màn hình chính.
- [ ] **Cài đặt → Sao lưu dữ liệu**: tải thử và mở được file.
- [ ] VietQR: nhập tài khoản nhận tiền, quét thử bằng app ngân hàng (có thể làm sau).

## Gặp lỗi

| Hiện tượng | Cách xử lý |
|---|---|
| `db push` báo sai mật khẩu | Supabase → **Database → Settings → Reset database password**, rồi chạy lại `link` |
| `user:create:prod` báo thiếu biến | `.env.production.local` còn dấu `#` đầu dòng, hoặc chưa lưu file |
| `user:create:prod` báo không có vai trò | Chưa chạy A3 |
| Trang báo chưa cấu hình Supabase | Thiếu biến ở B2. Thêm ở **Settings → Environment Variables** rồi **Redeploy** |
| `permission denied for table …` | Chưa chạy đủ migration. Làm lại A3 |
| Đăng nhập được nhưng tạo người dùng lỗi | Thiếu hoặc sai `SUPABASE_SECRET_KEY` trên Vercel |
| Vercel hiện trang trống hoặc 404 | Đang chạy nhánh `master` cũ. Làm B1 rồi deploy lại |
| App không vào được sau một thời gian không dùng | Supabase miễn phí đã tạm dừng project. Vào dashboard bấm khôi phục |

---

## Phần D — Gửi email (không bắt buộc)

Cần khi muốn dùng "Quên mật khẩu" và xác minh email lần đăng nhập đầu. Bỏ qua phần này thì app vẫn chạy bình thường.

### D1. Lấy SMTP miễn phí

Cách đơn giản nhất là dùng Gmail, không cần tên miền:

1. Vào tài khoản Google → **Bảo mật** → bật **Xác minh 2 bước**.
2. Tìm **Mật khẩu ứng dụng** (App passwords), tạo một mật khẩu mới. Google cho 16 ký tự.

Nếu có tên miền riêng, dùng Brevo hoặc Resend (đều có gói miễn phí).

### D2. Khai báo trong Supabase

1. **Authentication → Emails → SMTP Settings** → bật **Enable Custom SMTP**.
2. Điền: Sender email = địa chỉ Gmail, Sender name = tên shop, Host = `smtp.gmail.com`, Port = `465`, Username = địa chỉ Gmail, Password = mật khẩu ứng dụng 16 ký tự → **Save**.
3. Sang thẻ **Templates**, sửa hai mẫu thư **Magic Link** và **Reset Password**: dán nội dung file `supabase/templates/magic_link.html` và `supabase/templates/recovery.html`. Mỗi mẫu phải có `{{ .Token }}`, nếu không thư sẽ không có mã.
4. (Tuỳ chọn) **Authentication → Sign In / Providers → Email → Email OTP Length**: cloud mặc định 8 số; app nhận được cả 6 và 8 số, đặt 6 cho dễ gõ.

### D3. Bật trong app

Đăng nhập Super Admin → **Cài đặt → Xác minh email** → gửi thử mã cho chính mình và nhập mã. Nhận được mã rồi mới bật.

## Vận hành

### Sao lưu

| Cách | Khi nào | Dùng để |
|---|---|---|
| **Cài đặt → Sao lưu dữ liệu** (Excel) | Mỗi tuần, và sau khi đóng sổ một chuyến hàng | Tra cứu. **Không** nạp ngược vào app được |
| Lệnh bên dưới (SQL, cần mở Docker Desktop) | Trước mỗi lần cập nhật app | Khôi phục khi có sự cố |

```bash
npx supabase db dump --remote -f data/private/backup-schema.sql
npx supabase db dump --remote --data-only --use-copy -f data/private/backup-data.sql
```

`data/private/` không được đưa lên Git. File có thông tin khách hàng, hãy chép thêm một bản sang nơi riêng tư khác.

### Cập nhật phiên bản mới

1. Sao lưu bằng lệnh SQL ở trên.
2. Có migration mới thì chạy `npx supabase db push --remote --dry-run`, xem danh sách, rồi `npx supabase db push --remote`. **Làm trước khi đưa code lên.**
3. Đưa code lên `master`; Vercel tự cập nhật.
4. Lỗi sau khi cập nhật: Vercel → **Deployments** → bản trước → **…** → **Promote to Production**. Cách này chỉ lùi code, không lùi dữ liệu.

### Có chuyện lạ

- Xem ai đã sửa gì: **Người dùng → Nhật ký thao tác**.
- Nhân viên nghỉ hoặc mất điện thoại: khoá tài khoản ở **Người dùng**.
- Lộ secret key: tạo khoá mới ở Supabase, cập nhật trên Vercel, deploy lại, rồi xoá khoá cũ.
