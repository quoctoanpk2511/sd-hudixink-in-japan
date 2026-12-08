import { describe, expect, it } from "vitest";
import { runAction, toActionError, zodFail } from "./action-result";

describe("toActionError", () => {
  it("42501 -> không có quyền", () => {
    expect(toActionError({ code: "42501", message: "permission denied" })).toMatch(/không có quyền/);
  });
  it("PermissionError giữ message", () => {
    const e = Object.assign(new Error("Bạn không có quyền X"), { name: "PermissionError" });
    expect(toActionError(e)).toBe("Bạn không có quyền X");
  });
  it("P0001 giữ message tiếng Việt của RPC", () => {
    expect(toActionError({ code: "P0001", message: "Dòng chưa có giá vốn" })).toBe("Dòng chưa có giá vốn");
  });
  it("lỗi ràng buộc 23xxx", () => {
    expect(toActionError({ code: "23505" })).toMatch(/trùng/);
    expect(toActionError({ code: "23503" })).toMatch(/liên quan/);
    expect(toActionError({ code: "23502" })).toMatch(/bắt buộc/);
    expect(toActionError({ code: "23514" })).toMatch(/không hợp lệ/);
    expect(toActionError({ code: "23000" })).toMatch(/không hợp lệ/);
  });
  it("không lộ message kỹ thuật lạ", () => {
    expect(toActionError(new Error("connection refused 10.0.0.1"))).toBe("Đã xảy ra lỗi, vui lòng thử lại.");
    expect(toActionError(undefined)).toBe("Đã xảy ra lỗi, vui lòng thử lại.");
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
  it("gom lỗi theo field", () => {
    const r = zodFail({ issues: [{ path: ["items", 0, "qty"], message: "Sai SL" }, { path: [], message: "Chung" }] });
    expect(r.error).toBe("Sai SL");
    expect(r.fieldErrors["items.0.qty"]).toBe("Sai SL");
  });
});
