import { describe, expect, it } from "vitest";
import type { QuarterSeries, QuarterSeriesKey } from "./financials";
import { buildEpsHistory, buildEpsResults, buildIncomeFlows, pickInsiderTrades, shortMoney } from "./stock";

describe("buildEpsResults", () => {
  it("sorts oldest first and labels by fiscal quarter", () => {
    const results = buildEpsResults([
      { period: "2026-09-30", actual: 2.1, estimate: 1.98, quarter: 4, year: 2026 },
      { period: "2026-06-30", actual: 1.5, estimate: 1.6 },
    ]);
    expect(results.map((r) => r.label)).toEqual(["Q2 '26", "Q4 '26"]);
    expect(results[0]).toMatchObject({ actual: 1.5, estimate: 1.6 });
  });
});

describe("buildEpsHistory", () => {
  it("keeps the last quarters, oldest first, and reads missing numbers as null", () => {
    const raw = Array.from({ length: 20 }, (_, i) => ({
      fiscalDateEnding: `${2026 - Math.floor(i / 4)}-${["12", "09", "06", "03"][i % 4]}-30`,
      reportedEPS: String(2 - i * 0.01),
      estimatedEPS: i === 0 ? "None" : "1.5",
    }));
    const results = buildEpsHistory(raw, 16);
    expect(results).toHaveLength(16);
    expect(results[15]).toMatchObject({ label: "Q4 '26", actual: 2, estimate: null });
    expect(results[0].label).toBe("Q1 '23");
  });
});

describe("pickInsiderTrades", () => {
  it("keeps open-market buys and sells, newest first", () => {
    const trades = pickInsiderTrades([
      { name: "A", change: -100, transactionDate: "2026-09-07", transactionCode: "S", transactionPrice: 10 },
      { name: "B", change: 500, transactionDate: "2026-12-01", transactionCode: "A", transactionPrice: 0 },
      { name: "C", change: 20, transactionDate: "2026-12-06", transactionCode: "P", transactionPrice: 50 },
    ]);
    expect(trades).toEqual([
      { date: "2026-12-06", name: "C", kind: "BUY", shares: 20, value: 1000 },
      { date: "2026-09-07", name: "A", kind: "SELL", shares: 100, value: 1000 },
    ]);
  });

  it("joins lots sold by one person on one day", () => {
    const trades = pickInsiderTrades([
      { name: "A", change: -100, transactionDate: "2026-09-17", transactionCode: "S", transactionPrice: 10 },
      { name: "A", change: -50, transactionDate: "2026-09-17", transactionCode: "S", transactionPrice: 12 },
    ]);
    expect(trades).toEqual([{ date: "2026-09-17", name: "A", kind: "SELL", shares: 150, value: 1600 }]);
  });
});

describe("buildIncomeFlows", () => {
  const series = (values: Partial<Record<QuarterSeriesKey, (number | null)[]>>): QuarterSeries => ({
    name: "Test",
    ends: ["2026-06-30", "2026-09-30"],
    labels: ["Q2 FY2026", "Q3 FY2026"],
    series: new Proxy(values, { get: (t, k: string) => t[k as QuarterSeriesKey] ?? [null, null] }) as QuarterSeries["series"],
  });

  it("splits revenue into costs and profits", () => {
    const [flow] = buildIncomeFlows(
      series({
        revenue: [null, 100],
        grossProfit: [null, 60],
        operatingIncome: [null, 25],
        rnd: [null, 15],
        tax: [null, 5],
        netIncome: [null, 18],
      }),
    );
    expect(flow).toEqual({
      label: "Q3 FY2026",
      revenue: 100,
      grossProfit: 60,
      costOfRevenue: 40,
      rnd: 15,
      otherOpex: 20,
      operatingIncome: 25,
      tax: 5,
      netIncome: 18,
      interestAndOther: 2,
    });
  });

  it("skips quarters without revenue", () => {
    expect(buildIncomeFlows(series({ revenue: [null, null], grossProfit: [1, 1] }))).toEqual([]);
  });
});

describe("shortMoney", () => {
  it("writes money short", () => {
    expect(shortMoney(28_040_000_000)).toBe("$28.0B");
    expect(shortMoney(-718_000_000)).toBe("−$718.0M");
  });
});
