import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { costVndPerUnit, suggestedPrice } from "../src/lib/finance";
import { authFile, uid, vnd, type Role } from "./helpers";

/**
 * Luồng chính Giai đoạn 1 (PLAN §3, §5): khách -> đơn -> phiếu mua -> báo giá -> đợt -> cọc.
 * Chạy tuần tự, mỗi bước dùng đúng vai trò thật; dữ liệu mang hậu tố ngẫu nhiên nên chạy lại không đụng nhau.
 */
test.describe.configure({ mode: "serial" });

const run = uid();
const customerName = `Khách E2E ${run}`;
const unmatchedText = `hàng lạ chưa có trong danh mục ${run}`;
const batchName = `Đợt E2E ${run}`;
// Chế độ giá mua mặc định là VND (cài đặt purchase_currency): nhập thẳng 336.600 ₫ (= ví dụ PLAN §3.8, ¥1.980 × 170), hệ số quy đổi 1.
const UNIT_COST_VND = 336_600;
const FACTOR = 1;
const DEPOSIT_VND = 100_000;

let orderId = "";
let soNumber = "";
let batchId = "";
let expectedPrice = 0;

/** Số nguyên từ chuỗi tiền ("336.600 ₫" -> 336600; "—" -> 0). */
const digits = (s: string | null) => Number((s ?? "").replace(/\D/g, "") || 0);
/** Regex khớp "336.600 ₫" dù khoảng trắng là NBSP hay space. */
const vndRe = (n: number) => new RegExp(vnd(n).replace(/\./g, "\\.").replace(" ", "\\s"));

async function as(browser: Browser, role: Role): Promise<{ ctx: BrowserContext; page: Page }> {
  const ctx = await browser.newContext({ storageState: authFile(role) });
  return { ctx, page: await ctx.newPage() };
}

/** Không có cách viết tắt kiểu "420k" / "1,2tr" trong nội dung trang. */
async function expectNoKFormat(page: Page) {
  const text = await page.locator("main").innerText();
  expect(text).not.toMatch(/\d\s?k(VND|đ)?\b/i);
}

test("Admin VN tạo khách hàng", async ({ browser }) => {
  const { ctx, page } = await as(browser, "vn");
  await page.goto("/customers/new");
  await page.getByLabel("Tên khách hàng").fill(customerName);
  await page.getByLabel("Số điện thoại").fill("0900123456");
  await page.getByRole("button", { name: "Tạo khách hàng" }).click();
  await expect(page).toHaveURL(/\/customers\/[0-9a-f-]{36}$/);
  await expect(page.getByText(customerName).first()).toBeVisible();
  await ctx.close();
});

test("Admin VN tạo đơn: một dòng khớp SKU, một dòng tự do bị gắn Cần xác nhận", async ({ browser }) => {
  const { ctx, page } = await as(browser, "vn");
  await page.goto("/orders/new");

  await page.getByLabel("Khách hàng").fill(customerName);
  await page.getByRole("list", { name: "Kết quả tìm khách" }).getByRole("button", { name: new RegExp(customerName) }).click();
  await expect(page.getByLabel("Đổi khách hàng")).toBeVisible();

  // Dòng 1: gõ lời khách rồi chọn gợi ý (bí danh "kcn elixir").
  await page.getByLabel("Mô tả, mục 1").fill("kcn elixir");
  await page.getByRole("list", { name: "Gợi ý sản phẩm" }).getByRole("button", { name: /Elixir Tone up hồng/ }).first().click();
  await expect(page.getByText(/Đã khớp: Kem chống nắng Elixir Tone up hồng/)).toBeVisible();

  // Dòng 2: văn bản tự do, không chọn gợi ý.
  await page.getByRole("button", { name: "Thêm mục" }).click();
  await page.getByLabel("Mô tả, mục 2").fill(unmatchedText);
  await expect(page.getByText(/Chưa khớp SKU: mục sẽ được đánh dấu/)).toBeVisible();

  await page.getByRole("button", { name: "Tạo đơn", exact: true }).click();
  await expect(page).toHaveURL(/\/orders\/[0-9a-f-]{36}$/);
  orderId = page.url().split("/").pop()!;
  soNumber = (await page.getByRole("heading", { level: 2 }).first().innerText()).trim();
  expect(soNumber).toMatch(/^SO-/);

  await expect(page.locator("dd", { hasText: customerName }).first()).toBeVisible();
  await expect(page.getByText(unmatchedText).first()).toBeVisible();
  await expect(page.getByText(/^(Chưa hoàn chỉnh|Chưa khớp)/).first()).toBeVisible();
  await expect(page.getByText("1 mục chưa hoàn chỉnh")).toBeVisible();
  await ctx.close();
});

test("Admin JP tạo phiếu mua với giá VND, không có tỷ giá", async ({ browser }) => {
  const { ctx, page } = await as(browser, "jp");
  await page.goto("/purchases/new");
  // Chế độ VND: người dùng không thấy khái niệm tỷ giá trên form.
  await expect(page.getByText(/Tỷ giá hiện hành/)).toHaveCount(0);

  // Chỉ chọn dòng của khách vừa tạo (các lần chạy trước có thể còn dòng "Đã chốt").
  const row = page.getByRole("listitem").filter({ hasText: customerName });
  await expect(row).toHaveCount(1);
  // Chọn người bán TRƯỚC rồi mới tick dòng (hồi quy: thứ tự này từng làm sập trang vì đọc e.currentTarget trong updater).
  await page.getByLabel("Nhà cung cấp").selectOption({ label: "Matsumoto Kiyoshi" });
  await row.getByRole("checkbox").check();
  await expect(page.getByText("Đã có lỗi xảy ra")).toHaveCount(0);
  await expect(page.getByText(/Đã chọn\s*1\s*mục/)).toBeVisible();
  // Dòng tự do (chưa khớp SKU) chưa ở trạng thái Đã chốt nên không xuất hiện để mua.
  await expect(page.getByText(unmatchedText)).toHaveCount(0);

  await row.getByLabel("Giá mua / đơn vị (₫)").fill(String(UNIT_COST_VND));
  await expect(page.getByText(vndRe(UNIT_COST_VND)).first()).toBeVisible(); // tổng tạm tính cập nhật theo giá vừa nhập
  await page.getByRole("button", { name: "Tạo đơn mua hàng" }).click();

  await expect(page).toHaveURL(/\/purchases\/[0-9a-f-]{36}$/);
  await expect(page.getByText(/^PO-/).first()).toBeVisible();
  await expect(page.getByText("Matsumoto Kiyoshi").first()).toBeVisible();
  // Phiếu VND không hiện tỷ giá đã chốt; giá hiện bằng ₫.
  await expect(page.getByText("Tỷ giá đã chốt", { exact: true })).toHaveCount(0);
  await expect(page.getByText(vndRe(UNIT_COST_VND)).first()).toBeVisible();
  await expectNoKFormat(page);
  await ctx.close();
});

test("Báo giá: giá gợi ý khớp công thức PLAN §3.8, rồi ghi nhận khách đồng ý", async ({ browser }) => {
  const { ctx, page } = await as(browser, "vn");

  // Đơn đã có dòng được mua: nút "Báo giá (n dòng chờ)" xuất hiện trên chi tiết đơn.
  await page.goto(`/orders/${orderId}`);
  await expect(page.getByRole("link", { name: /Báo giá \(1 mục chờ\)/ })).toBeVisible();

  await page.goto(`/quotes?order=${orderId}`);
  await expect(page.getByRole("link", { name: /Chờ báo giá/ })).toBeVisible();
  const section = page.getByRole("region", { name: customerName });
  await expect(section).toBeVisible();

  const stat = (label: string) => section.getByText(label, { exact: true }).locator("xpath=following-sibling::dd");
  const costText = await stat("Giá vốn đơn vị").innerText();
  const shipText = await stat("Cước ước tính").innerText();
  const packText = await stat("Chi phí đóng gói ước tính").innerText();
  const suggestedText = await stat("Giá đề xuất").innerText();

  // Giá vốn VND = 336.600 × hệ số 1 (ví dụ PLAN §3.8).
  expect(costVndPerUnit(UNIT_COST_VND, FACTOR)).toBe(336_600);
  expect(digits(costText)).toBe(336_600);
  expect(costText).toMatch(vndRe(336_600));

  // Giá gợi ý = ceil((giá vốn + cước ước tính + đóng gói) × 1,2 / 5.000) × 5.000, tính lại từ các đầu vào hiển thị.
  const ship = digits(shipText); // "—" (chưa chọn đơn vị vận chuyển mặc định) = 0
  const pack = digits(packText) || 10_000;
  expectedPrice = Math.ceil(((336_600 + ship + pack) * 1.2) / 5_000) * 5_000;
  expect(suggestedPrice({ unitCostJpy: UNIT_COST_VND, fxRate: FACTOR, estShipping: ship, estPacking: pack })).toBe(expectedPrice);
  expect(digits(suggestedText)).toBe(expectedPrice);
  expect(suggestedText).toMatch(vndRe(expectedPrice));

  // Ô giá bán được điền sẵn bằng giá gợi ý.
  const priceInput = section.getByLabel("Giá bán (net) đơn vị");
  await expect(priceInput).toHaveValue(expectedPrice.toLocaleString("de-DE"));

  await section.getByRole("button", { name: /Báo giá cả đơn \(1\)/ }).click();
  // Dòng cuối rời hàng đợi: vẫn còn banner + tin nhắn để sao chép, và hàng đợi hiện trạng thái rỗng.
  await expect(page.getByText("Đã báo giá.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Sao chép báo giá" })).toBeVisible();
  await expect(page.getByText("Không có mục nào chờ báo giá")).toBeVisible();
  await expect(page.getByRole("link", { name: /Chờ khách phản hồi\s*1/ })).toBeVisible();

  // Chờ khách phản hồi -> đồng ý.
  await page.goto(`/quotes?tab=waiting&order=${orderId}`);
  const waiting = page.getByRole("region", { name: customerName });
  await expect(waiting.getByText(vndRe(expectedPrice)).first()).toBeVisible();
  await waiting.getByRole("button", { name: "Khách đồng ý cả đơn" }).click();
  await expect(page.getByText("Đã ghi nhận khách đồng ý.")).toBeVisible();
  await expect(page.getByText("Không có báo giá nào đang chờ khách")).toBeVisible();

  await page.goto(`/orders/${orderId}`);
  await expect(page.getByText(vndRe(expectedPrice)).first()).toBeVisible();
  await expect(page.getByText("Tổng giá đã báo").locator("xpath=following-sibling::dd")).toHaveText(vndRe(expectedPrice));
  await expectNoKFormat(page);
  await ctx.close();
});

test("Admin JP gom dòng vào đợt, thêm thùng và chi phí, báo cáo đợt hiện dòng", async ({ browser }) => {
  const { ctx, page } = await as(browser, "jp");

  await page.goto("/batches");
  await page.getByRole("button", { name: "Tạo chuyến hàng mới" }).click();
  const create = page.getByRole("dialog", { name: "Tạo chuyến hàng" });
  await create.getByLabel("Tên chuyến hàng").fill(batchName);
  await create.getByLabel("Đơn vị vận chuyển").selectOption({ label: "Ký gửi mẫu (dữ liệu demo)" });
  await create.getByRole("button", { name: "Tạo chuyến hàng" }).click();
  await expect(page).toHaveURL(/\/batches\/[0-9a-f-]{36}$/);
  batchId = page.url().split("/").pop()!;
  await expect(page.getByRole("heading", { level: 1 })).toContainText("BT-");

  // Tab Hàng: thêm dòng đã mua vào đợt.
  await page.getByRole("button", { name: "Thêm mục vào chuyến hàng" }).click();
  const assign = page.getByRole("dialog", { name: "Thêm mục đã mua" });
  await assign.getByRole("checkbox", { name: new RegExp(customerName) }).check();
  await assign.getByRole("button", { name: "Thêm các mục đã chọn vào chuyến hàng" }).click();
  await expect(assign.getByText("Đã thêm 1 mục vào chuyến hàng.")).toBeVisible();
  await assign.getByRole("button", { name: "Đóng" }).last().click();
  await expect(page.getByRole("table", { name: /Hàng trong chuyến hàng/ }).getByText(customerName)).toBeVisible();

  // Tab Thùng.
  await page.goto(`/batches/${batchId}?tab=parcels`);
  await page.getByLabel("Cân nặng (kg)").fill("1.5");
  await page.getByRole("button", { name: "Thêm thùng" }).click();
  await expect(page.getByText("Đã lưu thùng.")).toBeVisible();

  // Tab Chi phí: thêm chi phí đóng gói rồi tính lại.
  await page.goto(`/batches/${batchId}?tab=costs`);
  await page.getByRole("textbox", { name: "Số tiền", exact: true }).fill("20000");
  await page.getByRole("button", { name: "Thêm chi phí" }).click();
  await expect(page.getByText(/Đã thêm chi phí/)).toBeVisible();
  await page.getByRole("button", { name: /Tính lại & phân bổ/ }).click();
  await expect(page.getByText("Đã tính lại và phân bổ chi phí.")).toBeVisible();

  // Báo cáo đợt: có dòng của khách, doanh thu = giá đã chốt, VND đầy đủ.
  await page.goto(`/batches/${batchId}?tab=report`);
  const report = page.getByRole("table", { name: /Báo cáo chi tiết chuyến hàng/ });
  const line = report.getByRole("row").filter({ hasText: customerName });
  await expect(line).toHaveCount(1);
  await expect(line).toContainText("Kem chống nắng Elixir Tone up hồng");
  await expect(line.getByRole("cell").filter({ hasText: vndRe(expectedPrice) }).first()).toBeVisible();
  await expectNoKFormat(page);
  await ctx.close();
});

test("Admin VN ghi nhận cọc, số tiền đã nhận của đơn cập nhật", async ({ browser }) => {
  const { ctx, page } = await as(browser, "vn");

  const received = (p: Page) => p.getByText("Tiền cọc đã nhận", { exact: true }).locator("xpath=following-sibling::dd");
  await page.goto(`/orders/${orderId}`);
  await expect(received(page)).toHaveText(vndRe(0));

  await page.goto(`/payments/new?order=${orderId}`);
  await expect(page.getByLabel("Khách hàng")).toHaveValue(/.+/);
  await page.getByRole("combobox", { name: "Loại", exact: true }).selectOption({ label: "Tiền đặt cọc" });
  await page.getByRole("textbox", { name: "Số tiền", exact: true }).fill(String(DEPOSIT_VND));
  // Tự phân bổ toàn bộ vào đơn đang chọn.
  await expect(page.getByText(new RegExp(`Đã phân bổ\\s*${DEPOSIT_VND.toLocaleString("de-DE").replace(".", "\\.")}\\s₫`))).toBeVisible();
  await page.getByRole("button", { name: "Ghi nhận phiếu thu" }).click();
  await expect(page.getByText("Đã ghi nhận phiếu thu.")).toBeVisible();
  await expect(page).toHaveURL(/\/payments$/);

  await page.goto(`/orders/${orderId}`);
  await expect(received(page)).toHaveText(vndRe(DEPOSIT_VND));
  await expect(page.getByText(soNumber).first()).toBeVisible();
  await expectNoKFormat(page);
  await ctx.close();
});
