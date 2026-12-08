import { expect, test as setup } from "@playwright/test";
import { ACCOUNTS, authFile, login, type Role } from "./helpers";

for (const role of Object.keys(ACCOUNTS) as Role[]) {
  setup(`đăng nhập ${role}`, async ({ page }) => {
    await login(page, ACCOUNTS[role]);
    await expect(page).toHaveURL(/\/$/);
    await page.context().storageState({ path: authFile(role) });
  });
}
