import { expect, test, type Browser, type Page } from "@playwright/test";
import { authFile, vnd, type Role } from "./helpers";

/**
 * Phân quyền nhìn từ giao diện (PLAN §7). Ghi chú về dữ liệu quyền: migration 20261209000100 đang CẤP TẠM
 * finance.view_cost / finance.view_profit / report.profit cho cả admin_jp lẫn admin_vn (quyết định 2026-12-08),
 * nên mặc định Admin VN vẫn thấy giá vốn. Để kiểm tra đúng hành vi "thiếu quyền thì không lộ", Super Admin
 * tắt các quyền đó của Admin VN trên ma trận vai trò (đúng tính năng của sản phẩm), kiểm tra, rồi bật lại.
 */

const SEED_COST_VND = 336_600; // ¥1.980 × 170, dòng PURCHASED trong đơn mẫu của "Khách mẫu A"
const DENIED = "Không có quyền truy cập";
const REVOKED = [
  { code: "finance.view_cost", description: "Xem giá vốn, tỷ giá, cước ước tính" },
  { code: "finance.view_profit", description: "Xem lợi nhuận gộp, tỷ suất lợi nhuận" },
  { code: "report.profit", description: "Báo cáo lợi nhuận" },
];

const vndRe = (n: number) => new RegExp(vnd(n).replace(/\./g, "\\.").replace(" ", "\\s"));

async function openSeedOrder(page: Page) {
  await page.goto("/orders?q=" + encodeURIComponent("Khách mẫu A"));
  await page.getByRole("link", { name: /^SO-/ }).first().click();
  await expect(page).toHaveURL(/\/orders\/[0-9a-f-]{36}$/);
  await expect(page.locator("#items-title")).toBeVisible();
}

async function setAdminVnPermissions(browser: Browser, granted: boolean) {
  const ctx = await browser.newContext({ storageState: authFile("super") });
  const page = await ctx.newPage();
  await page.goto("/admin/roles");
  for (const p of REVOKED) {
    const want = granted ? "đã cấp" : "chưa cấp";
    const box = (state: string) =>
      page.getByRole("checkbox", { name: new RegExp(`^Quản trị Việt Nam: ${p.description}.*${state}$`) });
    if (await box(want).count()) continue; // đã đúng trạng thái
    await box(granted ? "chưa cấp" : "đã cấp").click();
    // Trong lúc lưu ô tick biến thành spinner; chờ nó quay lại đúng trạng thái mới.
    await expect(box(want)).toBeVisible();
  }
  await ctx.close();
}

test.describe("Super Admin thấy giá vốn và lợi nhuận", () => {
  test.use({ storageState: authFile("super") });

  test("chi tiết đơn có cột Giá vốn đơn vị", async ({ page }) => {
    await openSeedOrder(page);
    await expect(page.getByRole("columnheader", { name: "Giá vốn đơn vị" })).toBeVisible();
    await expect(page.getByRole("cell", { name: vndRe(SEED_COST_VND) }).first()).toBeVisible();
  });

  test("báo cáo theo đợt có Chi phí, LN gộp, Biên LN", async ({ page }) => {
    await page.goto("/reports");
    const table = page.getByRole("table", { name: "Báo cáo theo chuyến hàng" });
    await expect(table).toBeVisible();
    for (const h of ["Chi phí", "Lợi nhuận gộp", "Tỷ suất lợi nhuận"]) {
      await expect(table.getByRole("columnheader", { name: h })).toBeVisible();
    }
  });
});

test.describe("Admin VN bị thu hồi quyền xem giá vốn / lợi nhuận", () => {
  test.describe.configure({ mode: "serial" });

  test.beforeAll(async ({ browser }) => {
    await setAdminVnPermissions(browser, false);
  });
  test.afterAll(async ({ browser }) => {
    await setAdminVnPermissions(browser, true); // luôn trả lại cấu hình mặc định
  });

  test.use({ storageState: authFile("vn") });

  test("chi tiết đơn không lộ giá vốn, nhưng vẫn thấy giá bán", async ({ page }) => {
    await openSeedOrder(page);
    await expect(page.getByRole("columnheader", { name: "Giá bán (net)" })).toBeVisible();
    await expect(page.getByRole("columnheader", { name: "Giá vốn đơn vị" })).toHaveCount(0);
    await expect(page.getByText(vndRe(SEED_COST_VND))).toHaveCount(0);
    await expect(page.getByText(/Giá vốn/)).toHaveCount(0);
  });

  test("báo cáo theo đợt không có Chi phí / LN gộp / Biên LN", async ({ page }) => {
    await page.goto("/reports");
    const table = page.getByRole("table", { name: "Báo cáo theo chuyến hàng" });
    await expect(table).toBeVisible();
    await expect(table.getByRole("columnheader", { name: "Doanh thu", exact: true })).toBeVisible();
    for (const h of ["Chi phí", "Lợi nhuận gộp", "Tỷ suất lợi nhuận"]) {
      await expect(table.getByRole("columnheader", { name: h })).toHaveCount(0);
    }
    await expect(page.getByText(vndRe(SEED_COST_VND))).toHaveCount(0);
  });
});

test.describe("trang cần quyền hiện 'Không có quyền truy cập' (không chuyển hướng)", () => {
  const cases: { role: Role; path: string; why: string }[] = [
    { role: "jp", path: "/orders/new", why: "Admin JP không có order.create" },
    { role: "jp", path: "/quotes", why: "Admin JP không có quote.write / quote.accept" },
    { role: "jp", path: "/payments/new", why: "Admin JP không có payment.write" },
    { role: "jp", path: "/admin/users", why: "Admin JP không có user.manage" },
    { role: "jp", path: "/admin/roles", why: "Admin JP không có role.manage" },
    { role: "vn", path: "/purchases/new", why: "Admin VN không có purchase.write" },
    { role: "vn", path: "/purchases", why: "Admin VN không có purchase.write" },
    { role: "vn", path: "/batches", why: "Admin VN không có batch.write" },
    { role: "vn", path: "/vendors", why: "Admin VN không có vendor.write" },
    { role: "vn", path: "/carriers", why: "Admin VN không có carrier.write" },
    { role: "vn", path: "/admin/users", why: "Admin VN không có user.manage" },
    { role: "vn", path: "/settings", why: "Admin VN không có settings.write / settings.fx" },
  ];
  for (const c of cases) {
    test(`${c.role} vào ${c.path}: ${c.why}`, async ({ browser }) => {
      const ctx = await browser.newContext({ storageState: authFile(c.role) });
      const page = await ctx.newPage();
      await page.goto(c.path);
      await expect(page.getByRole("heading", { name: DENIED })).toBeVisible();
      await expect(page).toHaveURL(new RegExp(`${c.path.replace(/\//g, "\\/")}$`));
      await ctx.close();
    });
  }

  test("Super Admin vào được cùng các trang đó", async ({ browser }) => {
    const ctx = await browser.newContext({ storageState: authFile("super") });
    const page = await ctx.newPage();
    for (const path of ["/orders/new", "/purchases/new", "/batches", "/payments/new", "/admin/users", "/settings"]) {
      await page.goto(path);
      await expect(page.getByRole("main")).toBeVisible();
      await expect(page.getByRole("heading", { name: DENIED })).toHaveCount(0);
    }
    await ctx.close();
  });
});
