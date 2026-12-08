import { describe, expect, it } from "vitest";
import { priceRange } from "./price-summary";

describe("priceRange", () => {
  it("bỏ qua null/undefined", () => {
    expect(priceRange([null, 120000, undefined, 95000])).toEqual({ min: 95000, max: 120000 });
  });
  it("rỗng -> null", () => {
    expect(priceRange([])).toBeNull();
    expect(priceRange([null])).toBeNull();
  });
});
