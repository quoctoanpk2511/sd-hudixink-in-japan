import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { authFile, uid, type Role } from "./helpers";

/**
 * Công nợ theo khách + VietQR (Giai đoạn 2). Tự dựng khách có công nợ dương bằng UI
 * (đơn -> phiếu mua -> báo giá -> đồng ý -> đợt -> Đã giao) nên không phụ thuộc flow.spec.
 * Cài đặt tài khoản nhận tiền luôn được xoá về rỗng khi kết thúc.
 */
test.describe.configure({ mode: "serial" });

const run = uid();
const customerName = `Khách Nợ ${run}`;
let customerId = "";

async function as(browser: Browser, role: Role): Promise<{ ctx: BrowserContext; page: Page }> {
  const ctx = await browser.newContext({ storageState: authFile(role) });
  return { ctx, page: await ctx.newPage() };
}

/** Xoá thông tin tài khoản nhận tiền (nếu đang có) bằng nút "Xoá thông tin". */
async function clearBank(page: Page) {
  await page.goto("/settings?tab=payment");
  await expect(page.getByRole("heading", { name: /Tài khoản nhận tiền/ })).toBeVisible();
  const clear = page.getByRole("button", { name: "Xoá thông tin" });
  if (await clear.isVisible()) {
    await clear.click();
    await expect(page.getByText("Đã lưu tài khoản nhận tiền.")).toBeVisible();
  }
  await expect(page.getByText("Chưa cấu hình", { exact: true })).toBeVisible();
}

test.afterAll(async ({ browser }) => {
  const { ctx, page } = await as(browser, "super");
  await clearBank(page);
  await ctx.close();
});

test("Admin VN thấy mục Công nợ và trang danh sách", async ({ browser }) => {
  const { ctx, page } = await as(browser, "vn");
  await page.goto("/");
  await expect(page.getByRole("link", { name: /Công nợ/ }).first()).toBeAttached();
  await page.goto("/receivables");
  await expect(page.getByRole("heading", { level: 1, name: /Công nợ/ })).toBeVisible();
  await expect(page.getByText("Tổng còn nợ", { exact: true })).toBeVisible();
  await expect(page.getByText("Số khách còn nợ", { exact: true })).toBeVisible();
  await expect(page.getByText("Khách trả trước", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: /Còn nợ/ })).toBeVisible();
  await ctx.close();
});

test("Dựng khách có công nợ dương (đơn -> mua -> báo giá -> giao)", async ({ browser }) => {
  test.setTimeout(180_000);
  const { ctx, page } = await as(browser, "super");

  // Khách + đơn.
  await page.goto("/customers/new");
  await page.getByLabel("Tên khách hàng").fill(customerName);
  await page.getByLabel("Số điện thoại").fill("0900765432");
  await page.getByRole("button", { name: "Tạo khách hàng" }).click();
  await expect(page).toHaveURL(/\/customers\/[0-9a-f-]{36}$/);
  customerId = page.url().split("/").pop()!;

  await page.goto("/orders/new");
  await page.getByLabel("Khách hàng").fill(customerName);
  await page.getByRole("list", { name: "Kết quả tìm khách" }).getByRole("button", { name: new RegExp(customerName) }).click();
  await page.getByLabel("Mô tả, mục 1").fill("kcn elixir");
  await page.getByRole("list", { name: "Gợi ý sản phẩm" }).getByRole("button", { name: /Elixir Tone up hồng/ }).first().click();
  await page.getByRole("button", { name: "Tạo đơn", exact: true }).click();
  await expect(page).toHaveURL(/\/orders\/[0-9a-f-]{36}$/);
  const orderId = page.url().split("/").pop()!;

  // Phiếu mua.
  await page.goto("/purchases/new");
  const row = page.getByRole("listitem").filter({ hasText: customerName });
  await expect(row).toHaveCount(1);
  await page.getByLabel("Nhà cung cấp").selectOption({ label: "Matsumoto Kiyoshi" });
  await row.getByRole("checkbox").check();
  await row.getByLabel("Giá mua / đơn vị (₫)").fill("336600");
  await page.getByRole("button", { name: "Tạo đơn mua hàng" }).click();
  await expect(page).toHaveURL(/\/purchases\/[0-9a-f-]{36}$/);

  // Báo giá + khách đồng ý.
  await page.goto(`/quotes?order=${orderId}`);
  const section = page.getByRole("region", { name: customerName });
  await section.getByRole("button", { name: /Báo giá cả đơn \(1\)/ }).click();
  await expect(page.getByText("Đã báo giá.")).toBeVisible();
  await page.goto(`/quotes?tab=waiting&order=${orderId}`);
  await page.getByRole("region", { name: customerName }).getByRole("button", { name: "Khách đồng ý cả đơn" }).click();
  await expect(page.getByText("Đã ghi nhận khách đồng ý.")).toBeVisible();

  // Đợt hàng -> Đã giao.
  await page.goto("/batches");
  await page.getByRole("button", { name: "Tạo chuyến hàng mới" }).click();
  const create = page.getByRole("dialog", { name: "Tạo chuyến hàng" });
  await create.getByLabel("Tên chuyến hàng").fill(`Đợt công nợ ${run}`);
  await create.getByLabel("Đơn vị vận chuyển").selectOption({ label: "Ký gửi mẫu (dữ liệu demo)" });
  await create.getByRole("button", { name: "Tạo chuyến hàng" }).click();
  await expect(page).toHaveURL(/\/batches\/[0-9a-f-]{36}$/);
  const batchUrl = page.url();

  // Chuyển sang "Đã chuyển" cần mã vận đơn.
  await page.goto(`${batchUrl}?tab=costs`);
  await page.getByLabel("Mã vận đơn").fill(`VD${run}`);
  await page.getByRole("button", { name: "Lưu thông tin chuyến hàng" }).click();
  await expect(page.getByText("Đã lưu thông tin chuyến hàng.")).toBeVisible();
  await page.goto(batchUrl);

  await page.getByRole("button", { name: "Thêm mục vào chuyến hàng" }).click();
  const assign = page.getByRole("dialog", { name: "Thêm mục đã mua" });
  await assign.getByRole("checkbox", { name: new RegExp(customerName) }).check();
  await assign.getByRole("button", { name: "Thêm các mục đã chọn vào chuyến hàng" }).click();
  await expect(assign.getByText("Đã thêm 1 mục vào chuyến hàng.")).toBeVisible();
  await assign.getByRole("button", { name: "Đóng" }).last().click();

  for (const label of ["Đã đóng gói", "Đã gửi đi", "Đã về Việt Nam", "Đã giao"]) {
    await page.getByRole("checkbox", { name: "Chọn mục này" }).first().check();
    await page.getByRole("button", { name: label, exact: true }).click();
    await expect(page.getByText("Đã cập nhật trạng thái 1 mục.")).toBeVisible();
    await page.reload();
  }

  // Khách xuất hiện trong danh sách công nợ với số dương.
  await page.goto(`/receivables?q=${encodeURIComponent(customerName)}`);
  const link = page.getByRole("link", { name: new RegExp(customerName) }).first();
  await expect(link).toBeVisible();
  await expect(link.locator("xpath=ancestor::tr[1]")).toContainText(/\d\.\d{3}\s₫/);
  await ctx.close();
});

test("Sổ công nợ của khách: tóm tắt, sổ chi tiết có Giao hàng, không dùng định dạng k", async ({ browser }) => {
  const { ctx, page } = await as(browser, "vn");
  await page.goto(`/receivables/${customerId}`);
  await expect(page.getByRole("heading", { level: 1, name: new RegExp(customerName) })).toBeVisible();
  await expect(page.getByText("Còn nợ", { exact: true }).first()).toBeVisible();
  const ledger = page.getByRole("table", { name: /Sổ chi tiết công nợ/ });
  await expect(ledger.getByText("Giao hàng").first()).toBeVisible();
  await expect(ledger.getByRole("columnheader", { name: "Số dư" })).toBeAttached();
  await expect(page.getByRole("link", { name: /Ghi nhận phiếu thu/ })).toHaveAttribute("href", `/payments/new?customer=${customerId}`);
  expect(await page.locator("main").innerText()).not.toMatch(/\d\s?k(VND|đ)?\b/i);

  // Chi tiết khách có liên kết sang sổ công nợ.
  await page.goto(`/customers/${customerId}`);
  await expect(page.getByRole("link", { name: /Xem sổ công nợ/ })).toHaveAttribute("href", `/receivables/${customerId}`);
  await ctx.close();
});

test("Chưa cấu hình ngân hàng: hộp thoại QR báo Chưa cấu hình", async ({ browser }) => {
  const { ctx, page } = await as(browser, "super");
  await clearBank(page);

  await page.goto(`/receivables/${customerId}`);
  await expect(page.getByRole("status").filter({ hasText: "Chưa cấu hình tài khoản nhận tiền" })).toBeVisible();
  await page.getByRole("button", { name: "Mã QR thanh toán" }).click();
  const dialog = page.getByRole("dialog", { name: "Mã QR thanh toán" });
  await expect(dialog.getByText("Chưa cấu hình tài khoản nhận tiền")).toBeVisible();
  await expect(dialog.getByRole("link", { name: "Cài đặt" })).toBeVisible();
  await expect(dialog.getByRole("img", { name: /Mã QR chuyển khoản/ })).toHaveCount(0);
  await ctx.close();
});

test("Super Admin lưu ngân hàng, mã QR hiện SVG và nội dung bắt đầu bằng HDX", async ({ browser }) => {
  const { ctx, page } = await as(browser, "super");
  await page.goto("/settings?tab=payment");
  await page.getByLabel("Ngân hàng").selectOption("970436"); // Vietcombank
  await page.getByLabel("Số tài khoản").fill("0011001234567");
  await page.getByLabel("Tên chủ tài khoản").fill("Nguyen Van A");
  await page.getByRole("button", { name: "Lưu tài khoản nhận tiền" }).click();
  await expect(page.getByText("Đã lưu tài khoản nhận tiền.")).toBeVisible();
  await expect(page.getByText("Đã cấu hình", { exact: true })).toBeVisible();
  await expect(page.getByText(/•••• 4567/)).toBeVisible();

  await page.goto(`/receivables/${customerId}`);
  await page.getByRole("button", { name: "Mã QR thanh toán" }).click();
  const dialog = page.getByRole("dialog", { name: "Mã QR thanh toán" });
  await expect(dialog.getByRole("img", { name: /Mã QR chuyển khoản/ }).locator("svg")).toBeVisible();
  await expect(dialog.getByTestId("qr-content")).toHaveText(/^HDX\s/);
  await expect(dialog.getByText("NGUYEN VAN A")).toBeVisible();
  await expect(dialog.getByText("Vietcombank")).toBeVisible();

  // Đổi số tiền rồi cập nhật mã.
  await dialog.getByLabel("Số tiền cần thu").fill("123456");
  await dialog.getByRole("button", { name: "Cập nhật mã" }).click();
  await expect(dialog.getByText(/123\.456\s₫/).first()).toBeVisible();
  await ctx.close();
});
