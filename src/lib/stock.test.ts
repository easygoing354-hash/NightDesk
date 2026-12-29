import { describe, expect, it } from "vitest";
import type { QuarterSeries, QuarterSeriesKey } from "./financials";
import checkedEps from "../data/checked-eps.json";
import {
  announcedNotFiled,
  buildEpsHistory,
  buildEpsResults,
  buildIncomeFlows,
  earlyIncomeFlow,
  fiscalEpsLabels,
  nextQuarterLabel,
  pickInsiderTrades,
  shortMoney,
  waitingNote,
  trustedEps,
  type EpsResult,
} from "./stock";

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

describe("a quarter announced but not filed yet", () => {
  const eps: EpsResult[] = [
    { period: "2026-08-31", label: "Q3 '26", actual: 6.13, estimate: 6.09 },
    { period: "2026-11-30", label: "Q4 '26", actual: 5.14, estimate: 5.11, reported: "2026-12-09" },
  ];

  it("spots it when the newest EPS quarter ends well after the last filed quarter", () => {
    expect(announcedNotFiled(eps, "2026-08-29")?.period).toBe("2026-11-30");
    expect(announcedNotFiled(eps, "2026-11-27")).toBeNull();
    expect(announcedNotFiled(null, "2026-08-29")).toBeNull();
    expect(announcedNotFiled([...eps.slice(0, 1), { ...eps[1], actual: null }], "2026-08-29")).toBeNull();
  });

  it("names the next fiscal quarter", () => {
    expect(nextQuarterLabel("Q3 FY2026")).toBe("Q4 FY2026");
    expect(nextQuarterLabel("Q4 FY2026")).toBe("Q1 FY2027");
    expect(nextQuarterLabel("FY2026")).toBeNull();
  });

  it("builds its flow from Alpha Vantage's statement for that quarter", () => {
    const reports = [
      {
        fiscalDateEnding: "2026-11-28",
        totalRevenue: "6200000000",
        grossProfit: "None",
        costOfRevenue: "700000000",
        researchAndDevelopment: "1100000000",
        operatingIncome: "2300000000",
        incomeTaxExpense: "400000000",
        netIncome: "1850000000",
      },
      { fiscalDateEnding: "2026-08-29", totalRevenue: "6000000000", grossProfit: "5300000000" },
    ];
    const flow = earlyIncomeFlow(reports, "2026-11-30", "Q4 FY2026");
    expect(flow).toMatchObject({
      label: "Q4 FY2026",
      revenue: 6.2e9,
      grossProfit: 5.5e9,
      costOfRevenue: 7e8,
      rnd: 1.1e9,
      otherOpex: 2.1e9,
      interestAndOther: 5e7,
      early: true,
    });
    expect(earlyIncomeFlow(reports.slice(1), "2026-11-30", "Q4 FY2026")).toBeNull();
  });

  it("says when the full statement is due", () => {
    expect(waitingNote("Q4 FY2026", "2026-12-09")).toBe(
      "Q4 FY2026 was announced Dec 9. Its full income statement comes with the annual report, usually 4–6 weeks later.",
    );
    expect(waitingNote("Q2 FY2027")).toBe(
      "Q2 FY2027 has been announced. Its full income statement comes with the quarterly report, usually 2–4 weeks later.",
    );
  });

  it("keeps the announcement day in the EPS history", () => {
    const history = buildEpsHistory([
      { fiscalDateEnding: "2026-11-30", reportedDate: "2026-12-09", reportedEPS: "5.14", estimatedEPS: "5.11" },
      { fiscalDateEnding: "2026-08-31", reportedDate: "None", reportedEPS: "6.13", estimatedEPS: "6.09" },
    ]);
    expect(history.map((r) => r.reported)).toEqual([undefined, "2026-12-09"]);
  });
});

describe("fiscalEpsLabels", () => {
  const eps: EpsResult[] = [
    { period: "2026-05-31", label: "Q2 '26", actual: 1.7, estimate: 1.6 },
    { period: "2026-08-31", label: "Q3 '26", actual: 1.5, estimate: 1.4 },
    { period: "2026-11-30", label: "Q4 '26", actual: 1.9, estimate: 1.8 },
    { period: "2027-02-28", label: "Q1 '27", actual: 2.0, estimate: 1.9 },
  ];

  it("uses the company's fiscal quarters, counting on past the filings", () => {
    const out = fiscalEpsLabels(eps, ["2026-05-31", "2026-08-31"], ["Q4 FY2026", "Q1 FY2027"]);
    expect(out.map((r) => r.label)).toEqual(["Q4 FY26", "Q1 FY27", "Q2 FY27", "Q3 FY27"]);
  });

  it("keeps quarters older than the filings as they were", () => {
    const out = fiscalEpsLabels(eps, ["2026-08-31"], ["Q1 FY2027"]);
    expect(out[0].label).toBe("Q2 '26");
  });
});

describe("buildIncomeFlows without gross profit", () => {
  it("draws revenue straight into costs and operating profit", () => {
    const q = {
      name: "Oracle",
      ends: ["2026-08-31"],
      labels: ["Q1 FY2027"],
      series: { revenue: [15e9], grossProfit: [null], operatingIncome: [4.5e9], rnd: [2.6e9], tax: [0.5e9], netIncome: [3.4e9] },
    } as unknown as QuarterSeries;
    expect(buildIncomeFlows(q)[0]).toMatchObject({
      grossProfit: null,
      costOfRevenue: null,
      rnd: 2.6e9,
      otherOpex: 7.9e9,
      interestAndOther: 0.6e9,
    });
  });
});

describe("trustedEps", () => {
  const row = (period: string, actual: number | null, estimate = 1) => ({ period, label: period, actual, estimate });
  const history = [row("2025-08-31", 9), row("2025-11-30", 9), row("2026-08-31", 1.63), row("2026-11-30", 1.68)];
  // Finnhub dates Oracle's November quarter December 31.
  const recent = [row("2026-09-30", 1.92), row("2026-12-31", 2.04)];
  const show = (r: EpsResult[]) => r.map((x) => [x.period, x.actual]);

  it("shows only Finnhub's quarters for a stock that wasn't checked", () => {
    expect(show(trustedEps(history, recent, undefined))).toEqual([["2026-08-31", 1.92], ["2026-11-30", 2.04]]);
    expect(trustedEps(history, [], undefined)).toEqual([]);
  });

  it("adds older quarters only from the checked list, and leaves the rest empty", () => {
    expect(show(trustedEps(history, recent, { "2025-11-30": 2.26, "2026-11-30": 2.04 }))).toEqual([
      ["2025-08-31", null],
      ["2025-11-30", 2.26],
      ["2026-08-31", 1.92],
      ["2026-11-30", 2.04],
    ]);
  });

  it("drops the checked list when Finnhub's numbers no longer agree, as after a split", () => {
    const list = { "2025-11-30": 2.26, "2026-08-31": 3.84, "2026-11-30": 4.08 };
    expect(trustedEps(history, recent, list)).toHaveLength(2);
  });

  it("without Finnhub, shows the checked quarters only", () => {
    expect(show(trustedEps(history, [], { "2025-11-30": 2.26 })).map((r) => r[1])).toEqual([null, 2.26, null, null]);
  });

  it("the checked list covers 16 quarters of each holding", () => {
    for (const list of Object.values(checkedEps)) expect(Object.keys(list)).toHaveLength(16);
  });
});
