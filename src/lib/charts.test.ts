import { describe, expect, it } from "vitest";
import {
  annualGrowth,
  averageRatio,
  before,
  change,
  median,
  multiple,
  pricesAt,
  trailing,
} from "./charts";

describe("charts math", () => {
  it("adds up the last four quarters", () => {
    expect(trailing([1, 2, 3, 4, 5, null, 7, 8, 9])).toEqual([null, null, null, 10, 14, null, null, null, null]);
  });

  it("finds quarter-end prices from daily bars, newest first or not", () => {
    const bars = [
      { date: "2024-04-01", close: 12 },
      { date: "2024-03-28", close: 11 },
      { date: "2024-01-02", close: 10 },
    ];
    expect(pricesAt(["2023-12-31", "2024-03-30", "2024-06-30"], bars)).toEqual([null, 11, 12]);
  });

  it("gives no P/E for a loss", () => {
    expect(multiple([100, 100, null], [5, -2, 4])).toEqual([20, null, null]);
  });

  it("takes medians, changes and yearly growth", () => {
    expect(median([3, null, 1, 2])).toBe(2);
    expect(median([4, 1, 2, 3])).toBe(2.5);
    expect(change(10, 12)).toBeCloseTo(20);
    expect(change(-10, 5)).toBeNull();
    expect(annualGrowth(100, 133.1, 3)).toBeCloseTo(10);
    expect(annualGrowth(-1, 5, 3)).toBeNull();
  });

  it("looks back from the last reported quarter", () => {
    expect(before([1, 2, 3, 4, null], 2)).toBe(2);
  });

  it("averages margins as a ratio of sums", () => {
    expect(averageRatio([10, 30, null], [100, 100, 50], 12)).toBe(20);
  });
});
