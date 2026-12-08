# sd-hudixink-in-japan

Webapp quản lý mua hộ **mỹ phẩm và thực phẩm chức năng từ Nhật Bản gửi về Việt Nam**. Quy trình bán hàng và phân phối được mô phỏng theo module **SAP Sales & Distribution (SD)**: master data, đơn hàng, mua hàng, vận chuyển theo đợt, giao hàng, thanh toán và báo cáo doanh thu, lợi nhuận.

App chạy responsive trên điện thoại, máy tính bảng và máy tính.

> **Trạng thái:** Giai đoạn 0 (nền tảng) đã hoàn thành: khung ứng dụng, đăng nhập, phân quyền (RBAC), schema và RLS, seed dữ liệu demo, CI. Giai đoạn 1 (MVP thay thế Excel) là bước tiếp theo. Kế hoạch chi tiết nằm ở [docs/PLAN.md](docs/PLAN.md).

---

## Bài toán

Hiện tại đơn hàng và giá được quản lý bằng Excel (xem [report-batch-1.xlsx](data/private/report-batch-1.xlsx), báo cáo Đợt 1, chỉ có ở máy local). Cách làm này có các vấn đề sau:

- Khách đặt bằng tên tự do ("Mascara Majorlica", "KCN elixir"), nên phải đối chiếu tay với bảng giá và dễ nhầm biến thể (màu 99 hay 999, Curel 150ml hay 300ml).
- Giá vốn mua bằng JPY phải quy đổi tay; cước và đóng gói phải phân bổ tay cho từng món.
- Thiếu giá thì không tính được lợi nhuận, và khó biết dòng nào còn cần xác nhận.
- Không theo dõi được mỗi món đang ở đâu: mới trong wishlist, đã mua, đã gửi hay khách đã nhận.

## Tính năng chính

Bảng dưới là phạm vi mục tiêu theo [PLAN](docs/PLAN.md). Hiện mới Giai đoạn 0 hoàn thành; các chức năng nghiệp vụ chưa được triển khai.

| Module | Chức năng |
|---|---|
| **Sản phẩm** | Thông tin cơ bản, biến thể (màu / dung tích), bí danh tìm kiếm, mã JAN, khối lượng, giá vốn JPY, giá bán VND |
| **Người mua** | Thông tin liên hệ, địa chỉ nhận, lịch sử mua, công nợ |
| **Người bán** | Cửa hàng hoặc sàn ở Nhật (Matsukiyo, Don Quijote, Amazon JP, Rakuten…) |
| **Đơn vị vận chuyển** | Cước theo kg; tính theo cân thật (mặc định) hoặc cân quy đổi thể tích; phí tối thiểu không bắt buộc; tra mã vận đơn |
| **Phiếu mua** | Ghi nhận mua ở Nhật: giá JPY, người bán, ngày mua; tỷ giá hiện hành (mặc định **1 ¥ = 170 ₫**, Admin JP sửa được) được lưu cố định trên phiếu |
| **Đợt (Batch)** | Gom hàng gửi về VN, danh sách thùng, chi phí cước và đóng gói, phân bổ tự động; một đơn có thể giao qua nhiều đợt |
| **Đơn hàng** | Tạo nhanh trên mobile, dán danh sách từ Zalo, khớp sản phẩm, cờ "cần xác nhận" |
| **Báo giá** | Báo giá **sau khi biết giá vốn**: giá gợi ý = (giá vốn + cước ước tính + 10.000 ₫ đóng gói) × 120%, làm tròn lên 5.000 ₫; màn "Chờ báo giá"; sao chép báo giá gửi Zalo; ghi nhận riêng khi khách đồng ý |
| **Trạng thái** | Hàng: Wishlist → Đã chốt → Đã mua → Đã đóng gói → Đã chuyển → Đã về VN → Đã giao → Hoàn tất (thêm Huỷ, Hết hàng, Trả hàng). Giá: Chưa báo giá → Đã báo giá → Khách đồng ý / Từ chối |
| **Thanh toán** | Cọc (% mặc định cài ở Admin, hiện là 0%), thanh toán, công nợ theo khách, VietQR. Chưa xuất hoá đơn |
| **Doanh thu** | Báo cáo theo đợt, theo khách, theo sản phẩm, theo tháng; xuất Excel |
| **Phân quyền** | Super Admin, Admin JP, Admin VN; theo quyền (RBAC), Super Admin thêm được vai trò mới |

Công thức lợi nhuận (giữ như báo cáo hiện tại):

```
Doanh thu      = SL × giá bán
Tổng chi phí   = SL × (giá vốn JPY × tỷ giá trên phiếu mua + cước/đv + đóng gói/đv)
Lợi nhuận gộp  = Doanh thu − Tổng chi phí
```

Dòng thiếu dữ liệu **không bị ước đoán**. Dòng đó được tách riêng và đánh dấu "cần xác nhận".

Mọi số tiền hiển thị bằng **VND đầy đủ** (ví dụ `1.250.000 ₫`).

## Người dùng

| Vai trò | Số người | Việc chính |
|---|---|---|
| Super Admin | 1 | Toàn quyền: cài đặt, người dùng & vai trò, xem lợi nhuận, đóng sổ đợt |
| Admin JP | 1 | Đi mua, phiếu mua, sửa tỷ giá, đóng gói, gửi đợt |
| Admin VN | 2 | Tạo đơn, báo giá (xem được giá vốn), ghi nhận khách đồng ý, nhận hàng, giao hàng, thu tiền |

Vai trò được cấu hình bằng dữ liệu, không viết cứng trong code, nên sau này thêm vai trò mới (cộng tác viên, kế toán…) không phải sửa code.

## Công nghệ

- **Next.js 16.5** (App Router, TypeScript strict, `cacheComponents: true`). Middleware được đặt tên **`src/proxy.ts`** (export `proxy`). React 19.
- **Tailwind CSS v4** (token màu và font trong `src/app/globals.css`, không có `tailwind.config`). Component tự viết theo kiểu shadcn (cva + `cn`). Icon: `lucide-react`.
- **Supabase**: PostgreSQL 17, Auth (email + mật khẩu, tắt đăng ký công khai), Row Level Security. Client dùng `@supabase/ssr`.
- **zod** để validate input. **Vitest** cho unit test. **PGlite** (`@electric-sql/pglite`) chạy migration và seed trong `npm run db:check`, không cần Docker.
- Package manager: **npm** (không dùng pnpm).

**Thiết kế:** chuyên nghiệp, phong cách Nhật. Bảng màu gồm nền giấy washi, chữ mực sumi, **ai-iro (chàm)** làm màu chính, **shu (son đỏ)** làm màu nhấn như con dấu hanko, matcha cho thành công, yamabuki cho cảnh báo. Hoa văn **seigaiha** chỉ dùng làm nền phụ. Font: **Be Vietnam Pro** (nội dung), **Noto Serif** (tiêu đề), **Noto Serif JP** (chữ Nhật).

## Cài đặt

Yêu cầu:

- **Node.js ≥ 22.6** (khuyến nghị 24, CI chạy Node 24). `npm run user:create` chạy file `.ts` trực tiếp nhờ type stripping của Node.
- **Docker Desktop** (để chạy Supabase local).

```bash
git clone <repo-url>
cd sd-hudixink-in-japan
npm install

cp .env.example .env.local
npx supabase start      # chạy Postgres, Auth... local (cần Docker)
npx supabase status     # lấy API URL và publishable key
# Điền NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
# (và SUPABASE_SECRET_KEY nếu cần tạo user) vào .env.local

npx supabase db reset   # chạy migration + seed
npm run dev             # http://localhost:3000
```

Tài khoản demo local (từ `supabase/seed.sql`, mật khẩu chung `Hudixink@2026`). **Chỉ dùng cho môi trường dev local:**

| Email | Vai trò |
|---|---|
| superadmin@hudixink.local | Super Admin |
| jpadmin1@hudixink.local | Admin JP |
| vnadmin1@hudixink.local | Admin VN |
| vnadmin2@hudixink.local | Admin VN |

Tạo tài khoản thật (public sign-up đã tắt). Cần `SUPABASE_SECRET_KEY` trong `.env.local`:

```bash
npm run user:create -- --email ban@example.com --name "Họ tên" --role admin_jp --region JP
```

Tài khoản trên Supabase cloud (production): điền `.env.production.local` rồi chạy `npm run user:create:prod -- ...`.

### File môi trường (đều nằm trong `.gitignore`, không commit)

| File | Dùng khi | Trỏ tới |
|---|---|---|
| `.env.example` | Mẫu, **được** commit, không chứa key | — |
| `.env.local` | `npm run dev`, `npm run user:create` | Supabase local (`npx supabase status`) |
| `.env.production.local` | `npm run build` / `start`, `npm run user:create:prod` (ưu tiên hơn `.env.local`) | Supabase cloud |

Không đưa `SUPABASE_SECRET_KEY` hoặc `.env*` lên Git hay trình duyệt.

### Lệnh npm

| Lệnh | Mô tả |
|---|---|
| `npm run dev` | Chạy môi trường dev (http://localhost:3000) |
| `npm run build` | Build production |
| `npm run start` | Chạy bản build production |
| `npm run lint` | Kiểm tra ESLint |
| `npm run typecheck` | `next typegen` rồi `tsc --noEmit` |
| `npm test` | Unit test một lần (Vitest) |
| `npm run test:watch` | Vitest ở chế độ watch |
| `npm run db:check` | Chạy toàn bộ migration + seed trên PGlite và 49 kiểm tra RLS / tài chính. Không cần Docker |
| `npm run db:types` | Sinh `src/lib/supabase/database.types.ts` từ schema local (cần `supabase start`) |
| `npm run user:create -- ...` | Tạo tài khoản thật (xem mục trên) |
| `npm run format` | Format toàn bộ repo bằng Prettier |

Definition of done cho mọi thay đổi: `lint`, `typecheck`, `test`, `build` đều xanh; thay đổi SQL thì chạy thêm `db:check`.

## Cấu trúc thư mục

```
.
├── src/
│   ├── app/
│   │   ├── (auth)/login/           # Đăng nhập
│   │   ├── (app)/                  # Các module, có layout sidebar / bottom nav
│   │   │   ├── admin/users/
│   │   │   ├── batches/            # Đợt vận chuyển
│   │   │   ├── carriers/           # Đơn vị vận chuyển
│   │   │   ├── customers/          # Khách hàng
│   │   │   ├── orders/             # Đơn hàng
│   │   │   ├── payments/           # Thanh toán
│   │   │   ├── products/           # Sản phẩm
│   │   │   ├── purchases/          # Phiếu mua
│   │   │   ├── quotes/             # Báo giá
│   │   │   ├── reports/            # Báo cáo
│   │   │   ├── settings/           # Cài đặt
│   │   │   └── vendors/            # Người bán
│   │   ├── globals.css             # Token màu, font
│   │   └── layout.tsx
│   ├── components/
│   │   ├── ui/                     # Primitive: button, card, input, badge…
│   │   ├── brand/                  # Logo hanko, hoa văn seigaiha
│   │   └── layout/                 # App shell, sidebar, bottom nav, page header
│   ├── lib/
│   │   ├── auth.ts                 # Data Access Layer: getCurrentUser(), requirePermission()
│   │   ├── permissions.ts
│   │   ├── nav.ts                  # Menu và quyền yêu cầu
│   │   ├── finance.ts              # Công thức giá gợi ý, lợi nhuận (có unit test)
│   │   ├── format.ts               # Định dạng VND / JPY / ngày
│   │   └── supabase/               # Client server / browser / proxy
│   └── proxy.ts                    # Refresh session, chặn người chưa đăng nhập
├── supabase/
│   ├── migrations/
│   │   ├── 20261208000100_foundation.sql
│   │   ├── 20261208000200_master_data.sql
│   │   ├── 20261208000300_documents.sql
│   │   ├── 20261208000400_rls_and_views.sql
│   │   ├── 20261208000450_guards.sql
│   │   └── 20261208000500_reference_data.sql
│   ├── seed.sql                    # Dữ liệu dev local, 4 tài khoản demo
│   └── config.jsonc
├── scripts/
│   ├── create-user.ts              # npm run user:create
│   └── db-check.mjs                # npm run db:check
├── .claude/agents/                 # Định nghĩa subagent (xem mục dưới)
├── .github/workflows/ci.yml        # CI: lint, typecheck, test, build, db:check
├── docs/PLAN.md                    # Kế hoạch, mô hình dữ liệu, quyết định đã chốt
├── CLAUDE.md                       # Quy ước dự án cho Claude Code
├── data/private/                   # Dữ liệu thật (report-batch-1.xlsx…), không commit
└── package.json
```

## Làm việc với nhiều agent

Session chính của Claude Code chạy **Opus** (đặt trong `.claude/settings.json`) và đóng vai orchestrator: chia việc thành các gói độc lập theo vùng file, giao cho subagent, rồi tự kiểm chứng kết quả trước khi báo cáo. Các agent nằm trong `.claude/agents/`:

| Agent | Model | Phụ trách |
|---|---|---|
| `db-engineer` | opus | Schema, migration, RLS, view, function, seed |
| `backend-engineer` | sonnet | Server Actions, Data Access Layer, Supabase client, proxy, logic nghiệp vụ |
| `frontend-engineer` | sonnet | Design system, layout, trang, component, responsive |
| `test-engineer` | sonnet | Vitest, Playwright, CI |
| `code-reviewer` | opus | Review đúng / sai, bảo mật, RLS, khớp PLAN (chỉ đọc) |
| `docs-writer` | haiku | README, docs |

Quy tắc chi tiết và vùng file của từng agent xem trong [CLAUDE.md](CLAUDE.md).

## Tài liệu

- [docs/PLAN.md](docs/PLAN.md): phân tích, đề xuất chức năng, mô hình dữ liệu, phân quyền, lộ trình, các quyết định đã chốt và câu hỏi còn mở.
- [CLAUDE.md](CLAUDE.md): stack, lệnh, quy ước nghiệp vụ, bảo mật, UI và quy tắc làm việc với agent.

## License

[MIT](LICENSE) © 2026 Phan Quốc Toản
