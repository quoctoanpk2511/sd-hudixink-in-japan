/** Tóm tắt giá bán gần nhất của các biến thể đang bán: { min, max } hoặc null nếu chưa có giá. */
export function priceRange(prices: (number | null | undefined)[]): { min: number; max: number } | null {
  const nums = prices.filter((p): p is number => typeof p === "number" && Number.isFinite(p));
  if (nums.length === 0) return null;
  return { min: Math.min(...nums), max: Math.max(...nums) };
}
