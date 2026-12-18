import { describe, expect, it } from "vitest";
import { COMPARE_GROUPS, compareMetrics } from "./compare";
import type { QuarterSeries, QuarterSeriesKey } from "./financials";

// 16 quarters, Q1 FY2023 … Q4 FY2026; every quarter 10% above the same quarter a year before.
const labels = [2023, 2024, 2025, 2026].flatMap((y) => [1, 2, 3, 4].map((q) => `Q${q} FY${y}`));
const growing = (start: number) => labels.map((_, i) => start * 1.1 ** Math.floor(i / 4));
const flat = (v: number) => labels.map(() => v);
const keys: QuarterSeriesKey[] = [
  "revenue", "grossProfit", "operatingIncome", "netIncome", "eps", "operatingCashFlow", "capex", "rnd",
  "dividends", "buybacks", "shares", "currentAssets", "currentLiabilities", "cash", "securities",
  "debtCurrent", "debtLong", "equity", "assets",
];
const series = Object.fromEntries(keys.map((k) => [k, flat(0)])) as QuarterSeries["series"];
Object.assign(series, {
  revenue: growing(100),
  grossProfit: growing(50),
  netIncome: growing(20),
  eps: growing(1),
  operatingCashFlow: flat(30),
  capex: flat(5),
  dividends: flat(5),
  shares: flat(20),
  equity: flat(400),
});
const q: QuarterSeries = { name: "Test", ends: labels, labels, series };

describe("compareMetrics", () => {
  const m = compareMetrics(q, 50);
  const ttmEps = 1.1 ** 3 * 4;

  it("works out P/E, growth and margins from the last 12 months", () => {
    expect(m.pe).toBeCloseTo(50 / ttmEps);
    expect(m.epsGrowthTtm).toBeCloseTo(10);
    expect(m.epsGrowth3y).toBeCloseTo(10);
    expect(m.revenueGrowthQuarter).toBeCloseTo(10);
    expect(m.revenueGrowthLastYear).toBeCloseTo(10);
    expect(m.grossMargin).toBeCloseTo(50);
    expect(m.netMargin).toBeCloseTo(20);
  });

  it("uses market value for price ratios and yields", () => {
    const marketCap = 50 * 20;
    expect(m.ps).toBeCloseTo(marketCap / (100 * 1.1 ** 3 * 4));
    expect(m.pb).toBeCloseTo(marketCap / 400);
    expect(m.fcfYield).toBeCloseTo((100 / marketCap) * 100);
    expect(m.dividendYield).toBeCloseTo((20 / marketCap) * 100);
    expect(m.peg).toBeCloseTo(m.pe! / 10);
  });

  it("leaves out ratios that need a price when there is none", () => {
    const noPrice = compareMetrics(q, null);
    expect(noPrice.pe).toBeNull();
    expect(noPrice.ps).toBeNull();
    expect(noPrice.epsGrowthTtm).toBeCloseTo(10);
  });

  it("has a row for every measure", () => {
    const rows = COMPARE_GROUPS.flatMap((g) => g.rows.map((r) => r.key)).sort();
    expect(rows).toEqual(Object.keys(m).sort());
  });
});
