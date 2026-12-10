import { expect, test, type Page } from "@playwright/test";
import { authFile } from "./helpers";

/** Giao diện mobile (project "mobile" = Pixel 7, 412px): bottom nav < 1024px, sidebar chỉ từ 1024px. */
test.use({ storageState: authFile("vn") });

// Chỉ có ở `next dev`: nút công cụ Next.js nằm đè lên bottom nav và chặn click. Production không có.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => {
      const style = document.createElement("style");
      style.textContent = "nextjs-portal{display:none!important}";
      document.head.appendChild(style);
    });
  });
});

const bottomNav = (page: Page) => page.getByRole("navigation", { name: "Điều hướng nhanh" });

async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
}

test("hiện bottom nav, ẩn sidebar", async ({ page }) => {
  await page.goto("/");
  await expect(bottomNav(page)).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Điều hướng chính" })).toBeHidden();
  await expect(page.locator("aside")).toBeHidden();
});

test("vùng chạm của bottom nav cao ít nhất 44px", async ({ page }) => {
  await page.goto("/");
  const items = bottomNav(page).locator("a, button");
  await expect(items.first()).toBeVisible();
  const n = await items.count();
  expect(n).toBeGreaterThanOrEqual(4);
  for (let i = 0; i < n; i++) {
    const box = await items.nth(i).boundingBox();
    const label = (await items.nth(i).innerText()).trim();
    expect(box, `mục "${label}" phải hiển thị`).not.toBeNull();
    expect(box!.height, `mục "${label}" cao ${box!.height}px`).toBeGreaterThanOrEqual(44);
    expect(box!.width, `mục "${label}" rộng ${box!.width}px`).toBeGreaterThanOrEqual(44);
  }
});

test("các link trong bottom nav và mục 'Thêm' đều tới được", async ({ page }) => {
  await page.goto("/");
  await bottomNav(page).getByRole("link", { name: "Đơn bán hàng" }).click();
  await expect(page).toHaveURL(/\/orders$/);
  await expect(page.getByRole("heading", { name: /Đơn bán hàng/, level: 1 })).toBeVisible();

  await bottomNav(page).getByRole("link", { name: "Báo giá" }).click();
  await expect(page).toHaveURL(/\/quotes/);
  await expect(page.getByRole("heading", { name: /Báo giá/, level: 1 })).toBeVisible();

  await bottomNav(page).getByRole("link", { name: "Tổng quan" }).click();
  await expect(page).toHaveURL(/\/$/);

  // Các mục còn lại nằm trong hộp thoại "Thêm", gồm cả Đăng xuất.
  await bottomNav(page).getByRole("button", { name: "Thêm" }).click();
  const more = page.getByRole("dialog", { name: "Tất cả mục" });
  await expect(more).toBeVisible();
  await expect(more.getByRole("button", { name: /Đăng xuất/ })).toBeVisible();
  await more.getByRole("link", { name: /Thu tiền/ }).click();
  await expect(page).toHaveURL(/\/payments/);
});

test("danh sách đơn dùng được: thẻ xếp dọc, không tràn ngang, có nút tạo đơn nổi", async ({ page }) => {
  await page.goto("/orders");
  await expect(page.getByRole("heading", { name: /Đơn bán hàng/, level: 1 })).toBeVisible();
  await expect(page.getByRole("searchbox").or(page.getByPlaceholder(/Tìm theo số đơn/)).first()).toBeVisible();
  // Ở mobile, bảng chuyển thành thẻ: không có header cột.
  await expect(page.locator("thead").first()).toBeHidden();
  const order = page.getByRole("link", { name: /^SO-/ }).first();
  await expect(order).toBeVisible();
  expect((await order.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await expectNoHorizontalOverflow(page);

  const fab = page.getByRole("link", { name: "Tạo đơn mới" });
  await expect(fab).toBeVisible();
  const box = (await fab.boundingBox())!;
  expect(box.width).toBeGreaterThanOrEqual(44);
  expect(box.height).toBeGreaterThanOrEqual(44);

  await order.click();
  await expect(page).toHaveURL(/\/orders\/[0-9a-f-]{36}$/);
  await expectNoHorizontalOverflow(page);
});

test("trang tạo đơn dùng được trên mobile", async ({ page }) => {
  await page.goto("/orders");
  await page.getByRole("link", { name: "Tạo đơn mới" }).click();
  await expect(page).toHaveURL(/\/orders\/new$/);

  const customer = page.getByLabel("Khách hàng");
  await customer.fill("Khách mẫu A");
  const hit = page.getByRole("list", { name: "Kết quả tìm khách" }).getByRole("button", { name: /Khách mẫu A/ });
  await expect(hit).toBeVisible();
  expect((await hit.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await hit.click();
  await expect(page.getByLabel("Đổi khách hàng")).toBeVisible();

  await page.getByLabel("Lời khách đặt, mục 1").fill("kcn elixir");
  const suggestion = page.getByRole("list", { name: "Gợi ý sản phẩm" }).getByRole("button", { name: /Elixir Tone up hồng/ }).first();
  await expect(suggestion).toBeVisible();
  expect((await suggestion.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await suggestion.click();
  await expect(page.getByText(/Đã khớp:/)).toBeVisible();

  await page.getByRole("button", { name: "Thêm mục" }).click();
  await expect(page.getByLabel("Lời khách đặt, mục 2")).toBeFocused();

  // Nút gửi cuộn tới được, không bị bottom nav che. (Không gửi để không sinh thêm đơn.)
  const submit = page.getByRole("button", { name: "Tạo đơn", exact: true });
  await submit.scrollIntoViewIfNeeded();
  await expect(submit).toBeVisible();
  expect((await submit.boundingBox())!.height).toBeGreaterThanOrEqual(44);
});

// Hồi quy: lưới một cột ở mobile từng không có minmax(0,1fr) nên dòng hàng kéo trang tràn ngang.
test("trang tạo đơn không tràn ngang sau khi chọn khách và SKU", async ({ page }) => {
  await page.goto("/orders/new");
  await page.getByLabel("Khách hàng").fill("Khách mẫu A");
  await page.getByRole("list", { name: "Kết quả tìm khách" }).getByRole("button", { name: /Khách mẫu A/ }).click();
  await page.getByLabel("Lời khách đặt, mục 1").fill("kcn elixir");
  await page.getByRole("list", { name: "Gợi ý sản phẩm" }).getByRole("button", { name: /Elixir Tone up hồng/ }).first().click();
  await expect(page.getByText(/Đã khớp:/)).toBeVisible();
  await expectNoHorizontalOverflow(page);
});
