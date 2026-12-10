import { describe, expect, it } from "vitest";
import { buildBackupWorkbook, fetchAll } from "./backup";
import { loadWorkbook } from "./util";

describe("fetchAll", () => {
  const source = Array.from({ length: 2300 }, (_, i) => ({ id: i }));
  it("đọc hết, kể cả khi máy chủ giới hạn số dòng mỗi lần thấp hơn yêu cầu", async () => {
    const rows = await fetchAll("x", async (from, to) => ({
      rows: source.slice(from, Math.min(to + 1, from + 500)),
      total: source.length,
    }));
    expect(rows).toEqual(source);
  });
  it("bảng trống", async () => {
    expect(await fetchAll("x", async () => ({ rows: [], total: 0 }))).toEqual([]);
  });
  it("thiếu dòng thì báo lỗi, không xuất file thiếu", async () => {
    await expect(
      fetchAll("x", async (from) => ({ rows: from === 0 ? source.slice(0, 10) : [], total: 20 })),
    ).rejects.toThrow("10/20");
  });
});

it("buildBackupWorkbook: mỗi bảng một sheet, chuỗi bắt đầu bằng = không thành công thức", async () => {
  const buf = await buildBackupWorkbook(
    [
      { name: "customers", rows: [{ id: "1", name: "=1+1", tags: ["a"], amount_vnd: 250000 }] },
      { name: "brands", rows: [] },
    ],
    { title: "T", createdLabel: "C", createdAt: "now", tableLabel: "B", rowsLabel: "R" },
  );
  const wb = await loadWorkbook(buf);
  expect(wb.worksheets.map((w) => w.name)).toEqual(["INFO", "customers", "brands"]);
  expect(wb.getWorksheet("customers")!.getRow(2).values).toEqual([undefined, "1", "=1+1", '["a"]', 250000]);
  expect(wb.getWorksheet("INFO")!.getRow(5).values).toEqual([undefined, "customers", 1]);
});
