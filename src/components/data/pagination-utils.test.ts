import { describe, expect, it } from "vitest";
import { clampPage, pageCount, pageRange, pageWindow, parsePage } from "./pagination-utils";

describe("pagination-utils", () => {
  it("pageCount", () => {
    expect(pageCount(0, 20)).toBe(1);
    expect(pageCount(41, 20)).toBe(3);
  });
  it("parsePage / clampPage", () => {
    expect(parsePage(undefined)).toBe(1);
    expect(parsePage("abc")).toBe(1);
    expect(parsePage("-2")).toBe(1);
    expect(parsePage("4.7")).toBe(4);
    expect(parsePage(["2", "3"])).toBe(2);
    expect(clampPage(9, 3)).toBe(3);
    expect(clampPage(NaN, 3)).toBe(1);
  });
  it("pageWindow", () => {
    expect(pageWindow(1, 1)).toEqual([1]);
    expect(pageWindow(1, 5)).toEqual([1, 2, "gap", 5]);
    expect(pageWindow(3, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(pageWindow(10, 20)).toEqual([1, "gap", 9, 10, 11, "gap", 20]);
  });
  it("pageRange", () => {
    expect(pageRange(1, 20, 0)).toEqual({ from: 0, to: 0 });
    expect(pageRange(3, 20, 45)).toEqual({ from: 41, to: 45 });
  });
});
