import { expect, test } from "@playwright/test";
import { authFile } from "./helpers";

test.use({ storageState: authFile("super"), viewport: { width: 1600, height: 900 } });

test("trang Tổng quan không lỗi hydration", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(page.getByText("Việc cần làm")).toBeVisible();
  expect(errors.filter((m) => /hydrat|#418/i.test(m))).toEqual([]);
});

test("Kanban: kéo thẻ sang cột hợp lệ thì đổi trạng thái, cột không hợp lệ thì báo lỗi", async ({ page }) => {
  await page.goto("/orders?tab=board");
  const bought = page.locator('[data-column="PURCHASED"]');
  const packed = page.locator('[data-column="PACKED"]');
  await expect(bought).toBeVisible();
  const first = bought.locator("li").filter({ has: page.getByRole("link") }).first();
  test.skip((await first.count()) === 0, "cần ít nhất một mục ở trạng thái Đã mua");
  const so = (await first.getByRole("link").innerText()).trim();
  const title = ((await first.getByRole("button").getAttribute("aria-label")) ?? "").trim();
  const card = (col: typeof bought) => col.locator("li").filter({ hasText: so }).filter({ has: page.getByRole("button", { name: title, exact: true }) });
  const drag = async (from: typeof bought, to: typeof bought) => {
    await card(from).first().scrollIntoViewIfNeeded(); // bảng cuộn ngang
    await to.scrollIntoViewIfNeeded();
    const a = (await card(from).first().boundingBox())!;
    const b = (await to.boundingBox())!;
    await page.mouse.move(a.x + 30, a.y + 15);
    await page.mouse.down();
    await page.mouse.move(a.x + 60, a.y + 30, { steps: 3 });
    await page.mouse.move(b.x + b.width / 2, b.y + 120, { steps: 8 });
    await page.mouse.up();
  };

  await drag(bought, page.locator('[data-column="CONFIRMED"]'));
  await expect(page.getByText(/Không chuyển được từ/)).toBeVisible();

  const before = await card(packed).count();
  // Thẻ chuyển cột ngay (lạc quan); phải đợi server lưu xong rồi mới tải lại.
  const saved = () => page.waitForResponse((r) => r.request().method() === "POST" && r.url().includes("/orders"));
  let done = saved();
  await drag(bought, packed);
  await (await done).finished();
  await expect(card(packed)).toHaveCount(before + 1);
  await page.reload();
  await expect(card(packed)).toHaveCount(before + 1);

  done = saved();
  await drag(packed, bought); // trả lại như cũ
  await (await done).finished();
  await expect(card(packed)).toHaveCount(before);
});

test("quét mã JAN: không có camera thì báo rõ; có trong manifest PWA", async ({ page }) => {
  await page.goto("/products");
  await page.evaluate(() => Object.defineProperty(navigator, "mediaDevices", { value: undefined, configurable: true }));
  await page.getByRole("button", { name: "Quét mã vạch" }).click();
  await expect(page.getByText(/Không mở được camera/)).toBeVisible();
  const manifest = await page.request.get("/manifest.webmanifest");
  expect(manifest.ok()).toBe(true);
  expect((await manifest.json()).display).toBe("standalone");
});

test("hạn sử dụng: ghi trong 7 ngày thì cảnh báo ở Tổng quan và lọc được, để trống thì xoá", async ({ page }) => {
  await page.goto("/orders?tab=items&status=PURCHASED");
  const order = page.getByRole("main").getByRole("link", { name: /^SO-/ }).first();
  test.skip((await order.count()) === 0, "cần một mục Đã mua");
  await order.click();
  const add = page.getByRole("button", { name: "Thêm hạn sử dụng" }).first();
  await expect(add).toBeVisible();
  const soon = new Date(Date.now() + 3 * 86_400_000).toLocaleDateString("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" });
  await add.click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Hạn sử dụng").fill(soon);
  await dialog.getByRole("button", { name: "Lưu" }).click();
  await expect(page.getByText(/còn 3 ngày/).first()).toBeVisible();
  const url = page.url();

  await page.goto("/");
  await page.getByRole("link", { name: /Mục sắp hết hạn sử dụng/ }).click();
  await expect(page.getByText(/còn 3 ngày/).first()).toBeVisible();

  await page.goto(url);
  await page.getByRole("button", { name: "Sửa hạn sử dụng" }).first().click();
  await page.getByRole("dialog").getByLabel("Hạn sử dụng").fill("");
  await page.getByRole("dialog").getByRole("button", { name: "Lưu" }).click();
  await expect(page.getByText(/còn 3 ngày/)).toHaveCount(0);
});

test("Admin VN đổi được % lợi nhuận nhóm khách, có báo đã lưu, rồi trả lại", async ({ browser }) => {
  const ctx = await browser.newContext({ storageState: authFile("vn") });
  const vn = await ctx.newPage();
  await vn.goto("/settings");
  const input = vn.getByLabel("Nhóm Người nhà (%)");
  const old = await input.inputValue();
  for (const value of [old === "7" ? "8" : "7", old]) {
    await vn.goto("/settings");
    await input.fill(value);
    await vn.getByRole("button", { name: "Lưu % lợi nhuận" }).click();
    await expect(vn.getByText("Đã lưu % lợi nhuận cộng thêm.")).toBeVisible();
    await vn.waitForTimeout(1000); // dữ liệu mới về không được làm mất thông báo
    await expect(vn.getByText("Đã lưu % lợi nhuận cộng thêm.")).toBeVisible();
    await vn.reload();
    await expect(input).toHaveValue(value);
  }
  await ctx.close();
});
