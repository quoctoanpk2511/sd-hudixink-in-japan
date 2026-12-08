import { expect, type Page } from "@playwright/test";

export const PASSWORD = "Hudixink@2026";
export const ACCOUNTS = {
  super: "superadmin@hudixink.local",
  jp: "jpadmin1@hudixink.local",
  vn: "vnadmin1@hudixink.local",
  vn2: "vnadmin2@hudixink.local",
} as const;
export type Role = keyof typeof ACCOUNTS;
export const authFile = (role: Role) => `e2e/.auth/${role}.json`;

/** Hậu tố ngẫu nhiên để dữ liệu test không đụng nhau giữa các lần chạy. */
export const uid = () => Math.random().toString(36).slice(2, 8);

export async function login(page: Page, email: string, password = PASSWORD) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Mật khẩu").fill(password);
  await page.getByRole("button", { name: "Đăng nhập" }).click();
}

/** VND theo định dạng app: 1.250.000 ₫ (dấu chấm ngăn nghìn). */
export const vnd = (n: number) => n.toLocaleString("de-DE") + " ₫";

export async function expectToast(page: Page, text: string | RegExp) {
  await expect(page.getByText(text).first()).toBeVisible();
}
