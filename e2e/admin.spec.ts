import { expect, test } from "@playwright/test";
import ExcelJS from "exceljs";
import { authFile } from "./helpers";

test.describe("Super Admin", () => {
  test.use({ storageState: authFile("super") });

  test("nhật ký thao tác: có dữ liệu, lọc theo loại", async ({ page }) => {
    await page.goto("/admin/audit");
    const table = page.getByRole("table", { name: "Nhật ký thao tác" });
    await expect(table).toBeVisible();
    await page.getByRole("navigation", { name: "Lọc theo loại" }).getByRole("link", { name: "Chuyến hàng" }).click();
    await expect(page).toHaveURL(/table=batches/);
    await expect(table.getByRole("link", { name: /^SO-/ })).toHaveCount(0);
    await expect(table.getByRole("link", { name: /^BT-/ }).first()).toBeVisible();
  });

  test("sao lưu: tải file Excel có đủ bảng và giá", async ({ page }) => {
    await page.goto("/settings?tab=data");
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("link", { name: /Sao lưu dữ liệu/ }).click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/^hudixink-backup-.*\.xlsx$/);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(await download.path());
    for (const name of ["sales_orders", "order_items", "order_item_costs", "v_order_item_prices"]) {
      expect(wb.getWorksheet(name)?.rowCount ?? 0, name).toBeGreaterThan(1);
    }
  });
});

test("Admin VN không tải được file sao lưu", async ({ browser }) => {
  const ctx = await browser.newContext({ storageState: authFile("vn") });
  expect((await ctx.request.get("/settings/backup/export")).status()).toBe(403);
  await ctx.close();
});
