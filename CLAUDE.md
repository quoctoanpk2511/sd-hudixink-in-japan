# CLAUDE.md — sd-hudixink-in-japan

Webapp quản lý mua hộ mỹ phẩm / TPCN từ Nhật về Việt Nam theo mô hình **SAP Sales & Distribution**.
Nguồn sự thật về nghiệp vụ: **[docs/PLAN.md](docs/PLAN.md)**. Đọc mục liên quan trước khi code. Không tự đổi quyết định trong §10 của PLAN; nếu cần đổi, hỏi người dùng.

@AGENTS.md

## Stack

- **Next.js 16.5** (App Router, `src/`, TypeScript strict). Đây **không phải** Next.js trong dữ liệu huấn luyện: đọc `node_modules/next/dist/docs/` trước khi dùng API.
  - `cacheComponents: true`: mọi đọc request-time (`cookies()`, Supabase session, `searchParams`) phải nằm **trong `<Suspense>`**; nếu không, build báo lỗi. Layout không `await` session ở top-level.
  - `middleware` đã đổi tên thành **`src/proxy.ts`** (export `proxy`).
- **Supabase**: Postgres 17, Auth (email + mật khẩu; tắt đăng ký công khai), RLS. Client: `@supabase/ssr` (`getAll`/`setAll`, `auth.getClaims()`).
- Tailwind CSS v4 (token trong `src/app/globals.css`, không có `tailwind.config`), component tự viết theo kiểu shadcn (cva + `cn`). Icon: `lucide-react`. Validate: `zod`.
- Test: Vitest. Package manager: **npm** (không dùng pnpm).

## Lệnh

```bash
npm run dev          # http://localhost:3000
npm run lint
npm run typecheck
npm test             # vitest run
npm run build
npm run db:check     # chạy toàn bộ migration + seed trên PGlite (không cần Docker)
npm run verify       # lint + typecheck + test + db:check + build — bắt buộc xanh trước khi commit
npx supabase start   # stack local (cần Docker Desktop)
npx supabase db reset
npm run db:types     # sinh src/lib/supabase/database.types.ts (cần supabase start)
```

**Definition of done** cho mọi thay đổi: `npm run verify` xanh (lint, typecheck, test, db:check, build).
- Mỗi tính năng / sửa lỗi phải kèm test: logic TS → Vitest; SQL/RLS → kịch bản trong `scripts/db-check.mjs`.
- Sau mỗi phần việc hoàn chỉnh và `verify` xanh: tự commit và push lên nhánh **`develop`** (không cần hỏi). Không commit nếu còn test đỏ. Không push lên `master`.

**File môi trường** (không commit): `.env.local` (dev, Supabase local), `.env.production.local` (Supabase cloud). Chỉ `.env.example` được commit. Dữ liệu thật (Excel) để trong `data/private/` (gitignored).

## Cấu trúc

```
src/
  app/(auth)/login         đăng nhập
  app/(app)/...            các module (layout có sidebar / bottom nav)
  components/ui            primitive (button, card, input, badge…)
  components/brand         logo hanko, hoa văn seigaiha
  components/layout        app shell, sidebar, bottom nav, page header
  lib/supabase             client server / browser / proxy
  lib/auth.ts              Data Access Layer: getCurrentUser(), requirePermission()
  lib/nav.ts               menu + quyền yêu cầu
  lib/finance.ts           công thức tiền (giá gợi ý, lợi nhuận) — có unit test
  lib/format.ts            định dạng VND / JPY / ngày
  proxy.ts                 refresh session, chặn người chưa đăng nhập
supabase/migrations        SQL theo thứ tự timestamp, KHÔNG sửa migration đã merge, thêm file mới
supabase/seed.sql          dữ liệu dev local (4 user demo)
scripts/                   create-user.ts, db-check.mjs
docs/PLAN.md               kế hoạch & quyết định
```

## Quy ước bắt buộc

**Nghiệp vụ & dữ liệu**
- Tiền: VND `numeric(14,0)`, JPY `numeric(12,0)`, tỷ giá `numeric(10,4)`. Hiển thị **VND đầy đủ** `1.250.000 ₫` qua `formatVND()`; không bao giờ dùng kVND.
- Tỷ giá: một giá trị hiện hành `app_settings.fx_rate_jpy_vnd` (mặc định 170), **snapshot** vào phiếu mua / dòng đơn. Không tính lại chứng từ cũ.
- Giá gợi ý: `ceil((giá_vốn_vnd + cước_ước_tính + 10.000) × 1,2 / 5.000) × 5.000`. Chỉ tính trong `lib/finance.ts` và view SQL, và phải khớp nhau.
- Không xoá cứng chứng từ; dùng trạng thái `CANCELLED`.
- Số chứng từ sinh bằng `public.next_document_number('<object>')`.

**Bảo mật**
- Phân quyền **theo quyền, không theo tên vai trò**: SQL dùng `public.has_permission('order.create')`, TS dùng `requirePermission('order.create')`. Không viết `if role === 'admin_vn'`.
- Giá vốn nằm ở bảng `order_item_costs` (RLS: `finance.view_cost`); lợi nhuận chỉ lộ qua view khi có `finance.view_profit`. Ẩn trên UI là **chưa đủ**.
- Mọi Server Action tự kiểm tra quyền lại; không tin dữ liệu từ client. Validate input bằng zod.
- Không commit `.env*`. Không dùng service role key ở code chạy trên trình duyệt.

**UI / thiết kế (chuyên nghiệp, phong cách Nhật)**
- Bảng màu (token trong `globals.css`): nền giấy washi, chữ mực sumi, chính **ai-iro (chàm)**, nhấn **shu (son đỏ, như con dấu hanko)**, thành công matcha, cảnh báo yamabuki.
- Chữ: **Be Vietnam Pro** (nội dung), **Noto Serif** (tiêu đề, có dấu tiếng Việt), **Noto Serif JP** (chữ Nhật). Tiêu đề trang có phụ đề tiếng Nhật nhỏ, ví dụ "Đơn hàng · 注文".
- Nhiều khoảng trắng (ma 間), viền mảnh, bo góc nhỏ, bóng rất nhẹ; hoa văn seigaiha chỉ dùng làm nền phụ (sidebar, trang đăng nhập) với độ mờ thấp.
- Mobile-first: bottom nav dưới 1024px, sidebar từ 1024px trở lên. Vùng chạm ≥ 44px.
- Giao diện **song ngữ VI / EN** (mặc định VI, người dùng đổi ở nút ngôn ngữ, nhớ theo tài khoản). Mọi chữ hiển thị mới hoặc được sửa phải đi qua từ điển `src/i18n/messages/{vi,en}.ts` (`getT()` ở server, `useT()` ở client), không viết cứng một ngôn ngữ. Thuật ngữ theo **[docs/GLOSSARY.md](docs/GLOSSARY.md)** (EN = thuật ngữ SAP). Chữ Nhật chỉ để trang trí hoặc hiện tên gốc sản phẩm.

**Code**
- Server Component mặc định; `'use client'` chỉ khi cần tương tác.
- Import alias `@/*` → `src/*`. Không thêm dependency khi chưa có lý do rõ; nếu thêm thì ghi lý do trong báo cáo.
- Commit chỉ khi người dùng yêu cầu. Commit message tiếng Anh, dạng conventional (`feat:`, `fix:`, `chore:`…).

## Làm việc nhiều agent

Session chính chạy **Opus** (đặt trong `.claude/settings.json`), đóng vai **Orchestrator**:
1. Đọc PLAN, chia việc thành các gói **độc lập theo vùng file**, giao cho subagent phù hợp, có thể chạy song song.
2. Mỗi gói giao việc phải ghi rõ: mục tiêu, file được sửa, file **không** được sửa, hợp đồng (type / hàm / bảng) với gói khác, và tiêu chí hoàn thành.
3. Nhận kết quả, **tự kiểm chứng** (chạy lint/typecheck/test/build/db:check, đọc diff), gọi `code-reviewer` cho thay đổi lớn hoặc liên quan bảo mật, rồi mới báo người dùng.
4. Subagent gặp quyết định chưa rõ thì hỏi Orchestrator, không hỏi thẳng người dùng. Orchestrator tự đánh giá mức quan trọng:
   - **Quan trọng → hỏi người dùng:** tiền bạc (công thức giá, giá vốn, tỷ giá, lợi nhuận, công nợ, thanh toán), dữ liệu và server production (Supabase Cloud, Vercel, migration lên prod, xoá dữ liệu thật), bảo mật / phân quyền, quyết định đã chốt trong PLAN §10, việc khó đảo ngược.
   - **Không quan trọng → tự quyết** (đặt tên, bố cục, chữ hiển thị, cách cài đặt kỹ thuật bên trong), rồi ghi lại quyết định trong báo cáo cho người dùng.

| Agent (`.claude/agents/`) | Model | Phụ trách | Vùng file |
|---|---|---|---|
| `db-engineer` | opus | Schema, migration, RLS, view, function, seed | `supabase/**`, `scripts/db-*` |
| `backend-engineer` | sonnet | Server Actions, Data Access Layer, Supabase client, proxy, logic nghiệp vụ | `src/lib/**`, `src/proxy.ts`, `src/app/**/actions.ts` |
| `frontend-engineer` | sonnet | Design system, layout, trang, component, responsive | `src/app/**` (trừ actions), `src/components/**`, `globals.css` |
| `test-engineer` | sonnet | Vitest, Playwright, CI | `**/*.test.ts`, `e2e/**`, `.github/workflows/**`, `vitest.config.*` |
| `code-reviewer` | opus | Review đúng/sai, bảo mật, RLS, khớp PLAN. Chỉ đọc, không sửa code | — |
| `docs-writer` | haiku | README, PLAN (khi được giao), changelog | `README.md`, `docs/**` |

Quy tắc chung cho subagent: gặp quyết định chưa rõ thì **dừng và hỏi Orchestrator** (nêu các phương án và đề xuất), không tự quyết việc quan trọng và không hỏi thẳng người dùng; chỉ sửa trong vùng file được giao; cần đổi file ngoài vùng thì **dừng và báo lại** Orchestrator; không commit; kết thúc bằng báo cáo ngắn gồm file đã đổi, lệnh kiểm tra đã chạy và kết quả, việc còn dở.
