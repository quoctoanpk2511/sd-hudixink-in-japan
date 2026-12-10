import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { authFile, uid, vnd, type Role } from "./helpers";

/** Quy trình Báo giá → Đơn bán, huỷ / xoá đơn, và chuyến hàng xách tay. */
test.describe.configure({ mode: "serial" });

const run = uid();
const customerName = `Khách báo giá ${run}`;
const declined = `món khách không lấy ${run}`;
const PRICE = 455_000;
let orderId = "";
let quotationUrl = "";

const vndRe = (n: number) => new RegExp(vnd(n).replace(/\./g, "\\.").replace(" ", "\\s"));

async function as(browser: Browser, role: Role): Promise<{ ctx: BrowserContext; page: Page }> {
  const ctx = await browser.newContext({ storageState: authFile(role) });
  return { ctx, page: await ctx.newPage() };
}

test("tạo báo giá: chọn SKU thì ẩn ô nhập, bấm X thì hiện lại", async ({ browser }) => {
  const { ctx, page } = await as(browser, "vn");
  await page.goto("/customers/new");
  await page.getByLabel("Tên khách hàng").fill(customerName);
  await page.getByRole("button", { name: "Tạo khách hàng" }).click();
  await expect(page).toHaveURL(/\/customers\/[0-9a-f-]{36}$/);

  await page.goto("/quotes");
  await page.getByRole("link", { name: "Tạo báo giá" }).click();
  await page.getByLabel("Khách hàng").fill(customerName);
  await page.getByRole("list", { name: "Kết quả tìm khách" }).getByRole("button", { name: new RegExp(customerName) }).click();

  const request = page.getByLabel("Lời khách đặt, mục 1");
  const pick = () =>
    page.getByRole("list", { name: "Gợi ý sản phẩm" }).getByRole("button", { name: /Elixir Tone up hồng/ }).first().click();
  await request.fill("kcn elixir");
  await pick();
  await expect(request).toHaveCount(0);
  await page.getByRole("button", { name: "Bỏ khớp sản phẩm" }).click();
  await expect(request).toBeVisible();
  await pick();
  await page.getByLabel("Giá bán đơn vị, mục 1").fill(String(PRICE));

  await page.getByRole("button", { name: "Thêm mục" }).click();
  await page.getByLabel("Lời khách đặt, mục 2").fill(declined);
  await page.getByLabel("Giá bán đơn vị, mục 2").fill("100000");
  await page.getByRole("button", { name: "Tạo báo giá" }).click();

  await expect(page).toHaveURL(/\/quotes\/[0-9a-f-]{36}$/);
  quotationUrl = page.url();
  await expect(page.getByRole("heading", { level: 2 }).first()).toHaveText(/^QT-/);
  await ctx.close();
});

test("gửi khách, khách lấy một mục → đơn bán mang giá đã đồng ý", async ({ browser }) => {
  const { ctx, page } = await as(browser, "vn");
  await page.goto(quotationUrl);
  await page.getByRole("button", { name: "Đánh dấu đã gửi" }).click();
  await page.getByRole("button", { name: "Xác nhận" }).click();
  await expect(page.getByText("Đã gửi khách", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Khách đồng ý, tạo đơn" }).click();
  const dialog = page.getByRole("dialog", { name: "Tạo đơn bán từ báo giá" });
  // Mục chưa khớp sản phẩm không được chọn sẵn.
  await expect(dialog.getByRole("checkbox", { name: /Elixir/ })).toBeChecked();
  await expect(dialog.getByRole("checkbox", { name: new RegExp(declined) })).not.toBeChecked();
  await dialog.getByRole("button", { name: "Tạo đơn bán" }).click();

  await expect(page).toHaveURL(/\/orders\/[0-9a-f-]{36}$/);
  orderId = page.url().split("/").pop()!;
  await expect(page.getByText(vndRe(PRICE)).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Người phụ trách", { exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Người tạo", { exact: true }).filter({ visible: true })).toBeVisible();
  const flow = page.getByRole("region", { name: "Luồng chứng từ" });
  await expect(flow.getByRole("listitem").first()).toContainText("Báo giá");
  await expect(flow.getByRole("link", { name: /^QT-/ })).toBeVisible();

  await page.goto(quotationUrl);
  await expect(page.getByText("Đã tạo đơn", { exact: true })).toBeVisible();
  await expect(page.getByText("Khách không lấy mục này")).toBeVisible();
  await ctx.close();
});

test("admin thường huỷ đơn nhưng không xoá được; Super Admin xoá được", async ({ browser }) => {
  const vn = await as(browser, "vn");
  await vn.page.goto(`/orders/${orderId}`);
  await vn.page.getByRole("button", { name: "Huỷ đơn" }).click();
  await vn.page.getByLabel("Lý do huỷ").fill("khách đổi ý");
  await vn.page.getByRole("button", { name: "Xác nhận huỷ đơn" }).click();
  await expect(vn.page.getByText("Đã huỷ").first()).toBeVisible();
  await expect(vn.page.getByRole("button", { name: "Huỷ đơn" })).toHaveCount(0);
  await expect(vn.page.getByRole("button", { name: "Xoá đơn" })).toHaveCount(0);
  await vn.ctx.close();

  const su = await as(browser, "super");
  await su.page.goto(`/orders/${orderId}`);
  await su.page.getByRole("button", { name: "Xoá đơn" }).click();
  await su.page.getByRole("button", { name: "Xoá vĩnh viễn" }).click();
  await expect(su.page).toHaveURL(/\/orders$/);
  await su.page.goto(quotationUrl);
  await expect(su.page.getByRole("heading", { level: 2 }).first()).toHaveText(/^QT-/);
  await su.ctx.close();
});

test("tạo chuyến hàng xách tay", async ({ browser }) => {
  const { ctx, page } = await as(browser, "jp");
  await page.goto("/batches");
  await page.getByRole("button", { name: "Tạo chuyến hàng mới" }).click();
  const dialog = page.getByRole("dialog", { name: "Tạo chuyến hàng" });
  await dialog.getByLabel("Tên chuyến hàng").fill(`Xách tay ${run}`);
  await dialog.getByLabel("Hình thức vận chuyển").selectOption({ label: "Xách tay" });
  await expect(dialog.getByLabel("Đơn vị vận chuyển")).toHaveCount(0);
  await dialog.getByLabel("Người xách tay").fill(`Người xách ${run}`);
  await dialog.getByRole("button", { name: "Tạo chuyến hàng" }).click();
  await expect(page).toHaveURL(/\/batches\/[0-9a-f-]{36}$/);
  await expect(page.getByText(new RegExp(`Xách tay · Người xách ${run}`))).toBeVisible();
  await ctx.close();
});

test("nút bấm hiện con trỏ bàn tay", async ({ browser }) => {
  const { ctx, page } = await as(browser, "vn");
  await page.goto("/orders/new");
  const button = page.getByRole("button", { name: "Tạo đơn", exact: true });
  await expect(button).toBeVisible();
  expect(await button.evaluate((el) => getComputedStyle(el).cursor)).toBe("pointer");
  await ctx.close();
});
