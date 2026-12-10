import { describe, expect, it } from "vitest";
import { runAction, describeError, zodFail } from "./action-result";

describe("describeError", () => {
  it("42501 -> không có quyền", () => {
    expect(describeError({ code: "42501", message: "permission denied" }, "vi")).toMatch(/không có quyền/);
  });
  it("PermissionError: câu chung theo ngôn ngữ, không lộ mã quyền", () => {
    const e = Object.assign(new Error("thiếu quyền x.y"), { name: "PermissionError" });
    expect(describeError(e, "vi")).toBe("Bạn không có quyền thực hiện thao tác này.");
    expect(describeError(e, "en")).toBe("You are not authorized to perform this action.");
  });
  it("42501 từ RPC có câu cụ thể thì dịch câu đó", () => {
    expect(describeError({ code: "42501", message: "Bạn không có quyền sửa đợt này" }, "en")).toBe("You are not authorized to edit this shipment.");
  });
  it("P0001 giữ message tiếng Việt của RPC", () => {
    expect(describeError({ code: "P0001", message: "Dòng chưa có giá vốn" }, "vi")).toBe("Dòng chưa có giá vốn");
  });
  it("lỗi ràng buộc 23xxx", () => {
    expect(describeError({ code: "23505" }, "vi")).toMatch(/trùng/);
    expect(describeError({ code: "23503" }, "vi")).toMatch(/liên quan/);
    expect(describeError({ code: "23502" }, "vi")).toMatch(/bắt buộc/);
    expect(describeError({ code: "23514" }, "vi")).toMatch(/không hợp lệ/);
    expect(describeError({ code: "23000" }, "vi")).toMatch(/không hợp lệ/);
  });
  it("không lộ message kỹ thuật lạ", () => {
    expect(describeError(new Error("connection refused 10.0.0.1"), "vi")).toBe("Đã xảy ra lỗi, vui lòng thử lại.");
    expect(describeError(undefined, "vi")).toBe("Đã xảy ra lỗi, vui lòng thử lại.");
  });
});

describe("runAction", () => {
  it("thành công", async () => {
    expect(await runAction(async () => 5, "ok")).toEqual({ ok: true, data: 5, message: "ok" });
  });
  it("bắt lỗi", async () => {
    const r = await runAction(async () => {
      throw { code: "P0001", message: "Lỗi nghiệp vụ" };
    });
    expect(r).toEqual({ ok: false, error: "Lỗi nghiệp vụ" });
  });
  it("ném lại redirect của Next", async () => {
    await expect(
      runAction(async () => {
        throw Object.assign(new Error("x"), { digest: "NEXT_REDIRECT;replace;/x" });
      }),
    ).rejects.toThrow();
  });
});

describe("zodFail", () => {
  it("gom lỗi theo field", async () => {
    const r = await zodFail({ issues: [{ path: ["items", 0, "qty"], message: "Sai SL" }, { path: [], message: "Chung" }] });
    expect(r.error).toBe("Sai SL");
    expect(r.fieldErrors["items.0.qty"]).toBe("Sai SL");
  });
});

describe("describeError · ràng buộc CHECK", () => {
  const err = (name: string) => ({ code: "23514", message: `new row for relation "order_items" violates check constraint "${name}"` });
  it("ràng buộc quen thuộc có câu riêng, còn lại dùng câu chung", () => {
    expect(describeError(err("order_items_variant_required"), "vi")).toContain("chưa khớp sản phẩm");
    expect(describeError(err("order_items_accepted_before_delivery"), "en")).toContain("not accepted");
    expect(describeError(err("order_items_qty_check"), "vi")).toBe("Dữ liệu không hợp lệ so với quy tắc của hệ thống.");
  });
});
