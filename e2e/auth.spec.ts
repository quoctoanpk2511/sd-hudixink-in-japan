import { expect, test } from "@playwright/test";
import { ACCOUNTS, authFile, login } from "./helpers";

test.describe("đăng nhập / đăng xuất", () => {
  test("người chưa đăng nhập bị chuyển về /login", async ({ page }) => {
    for (const path of ["/", "/orders", "/settings", "/admin/users"]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/login/);
    }
  });

  test("sai mật khẩu hiện lỗi, đúng thì vào được rồi đăng xuất", async ({ page }) => {
    await login(page, ACCOUNTS.vn, "sai-mat-khau");
    await expect(page.getByRole("alert")).toBeVisible();
    await expect(page).toHaveURL(/\/login/);
    await login(page, ACCOUNTS.vn);
    await expect(page).toHaveURL(/\/$/);
    await page.getByRole("button", { name: /Đăng xuất/ }).first().click();
    await expect(page).toHaveURL(/\/login/);
    await page.goto("/orders");
    await expect(page).toHaveURL(/\/login/);
  });
});

test.describe("menu theo quyền", () => {
  test.describe("Admin JP", () => {
    test.use({ storageState: authFile("jp") });
    test("không thấy Người dùng, thấy Cài đặt và Phiếu mua", async ({ page }) => {
      await page.goto("/");
      const nav = page.getByRole("navigation").first();
      await expect(nav.getByRole("link", { name: /Đơn mua hàng/ })).toBeVisible();
      await expect(nav.getByRole("link", { name: /Cài đặt/ })).toBeVisible();
      await expect(nav.getByRole("link", { name: /Người dùng/ })).toHaveCount(0);
      await page.goto("/admin/users");
      // Trang không chuyển hướng mà hiện thông báo thiếu quyền, và không lộ danh sách người dùng.
      await expect(page.getByRole("heading", { name: "Không có quyền truy cập" })).toBeVisible();
      await expect(page.getByText("superadmin@hudixink.local")).toHaveCount(0);
    });
  });
  test.describe("Super Admin", () => {
    test.use({ storageState: authFile("super") });
    test("thấy Người dùng", async ({ page }) => {
      await page.goto("/");
      await expect(page.getByRole("navigation").first().getByRole("link", { name: /Người dùng/ })).toBeVisible();
    });
  });
  test.describe("Admin VN", () => {
    test.use({ storageState: authFile("vn") });
    test("không thấy Người dùng; vào Cài đặt chỉ thấy % lợi nhuận", async ({ page }) => {
      await page.goto("/");
      const nav = page.getByRole("navigation").first();
      await expect(nav.getByRole("link", { name: /Người dùng/ })).toHaveCount(0);
      await page.goto("/settings");
      await expect(page.getByRole("heading", { name: /% lợi nhuận cộng thêm/ })).toBeVisible();
      await expect(page.getByRole("heading", { name: /Tỷ giá hiện hành|Giá trị mặc định|Tài khoản nhận tiền/ })).toHaveCount(0);
    });
  });
});
