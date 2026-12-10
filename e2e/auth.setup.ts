import { expect, test as setup } from "@playwright/test";
import { ACCOUNTS, authFile, login, type Role } from "./helpers";

for (const role of Object.keys(ACCOUNTS) as Role[]) {
  setup(`đăng nhập ${role}`, async ({ page }) => {
    await login(page, ACCOUNTS[role]);
    await expect(page).toHaveURL(/\/$/);
    // Test tìm theo chữ tiếng Việt; không phụ thuộc ngôn ngữ đang lưu ở hồ sơ tài khoản.
    await page.context().addCookies([{ name: "hdx_locale", value: "vi", url: page.url() }]);
    await page.context().storageState({ path: authFile(role) });
  });
}
