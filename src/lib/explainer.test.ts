import { describe, expect, it } from "vitest";
import { buildExplainer, completedDeals } from "./explainer";
import type { FinancialsData } from "./financials";

const fa: FinancialsData = {
  symbol: "TST",
  name: "Test Corp",
  period: "quarterly",
  years: [
    { label: "Q1 FY2025", end: "2025-03-31" },
    { label: "Q2 FY2025", end: "2025-06-30" },
    { label: "Q3 FY2025", end: "2025-09-30" },
    { label: "Q4 FY2025", end: "2025-12-31" },
    { label: "Q1 FY2026", end: "2026-03-31" },
  ],
  sections: [
    {
      title: "Income statement",
      rows: [
        { label: "Revenue", format: "money", values: [100, 110, 120, 130, 150] },
        { label: "Gross profit", format: "money", values: [40, 44, 48, 52, 60] },
        { label: "Operating income", format: "money", values: [20, 22, 24, 26, 30] },
        { label: "Net income", format: "money", values: [15, 16, 18, 20, 24] },
        { label: "EPS (diluted)", format: "perShare", values: [1, 1.1, 1.2, 1.3, 1.6] },
      ],
    },
    {
      title: "Margins",
      rows: [{ label: "Net margin", format: "percent", values: [15, 14.5, 15, 15.4, 16] }],
    },
    {
      title: "Cash flow",
      rows: [
        { label: "Operating cash flow", format: "money", values: [20, 20, 20, 20, 25] },
        { label: "Capital spending", format: "money", values: [-5, -5, -5, -5, -10] },
        { label: "Acquisitions", format: "money", values: [null, -40, null, null, null] },
      ],
    },
  ],
};

describe("explainer", () => {
  const data = buildExplainer(
    fa,
    [
      { period: "2025-12-31", actual: 1.25, estimate: 1.3 },
      { period: "2026-03-31", actual: 1.6, estimate: 1.5 },
    ],
    [{ date: "2025-05-01", url: "https://www.sec.gov/x" }],
    [
      { label: "FY2025", value: 40, partial: false },
      { label: "FY2026 so far", value: 0, partial: true },
    ],
  )!;
  const scene = (kind: string, title?: string) =>
    data.scenes.find((s) => s.kind === kind && (!title || s.title === title))!;

  it("tells the story of the latest quarter against the year before", () => {
    expect(data.quarter).toBe("Q1 FY2026");
    expect(scene("growth").caption).toContain("up 50.0% from $100 in Q1 FY2025");
  });

  it("walks from sales to profit, and from cash to free cash", () => {
    const steps = scene("steps", "Where the money went");
    expect(steps.kind === "steps" && steps.steps.map((s) => s.value)).toEqual([150, -90, 60, -30, 30, -6, 24]);
    const cash = scene("steps", "Cash in, cash out");
    expect(cash.kind === "steps" && cash.steps.at(-1)!.value).toBe(15);
  });

  it("uses the newest estimate and calls a beat", () => {
    const beat = scene("beat");
    expect(beat.kind === "beat" && beat.verdict).toBe("Beat");
    expect(beat.caption).toContain("6.7% above");
  });

  it("counts money spent on acquisitions and lists deal filings", () => {
    const deals = scene("deals");
    expect(deals.caption).toContain("paid $40 in FY2025 in cash");
    expect(deals.kind === "deals" && deals.deals).toHaveLength(1);
  });
});

describe("explainer with a company's own fiscal calendar", () => {
  // Oracle-like: quarters end Aug 31, Nov 30, Feb 28, May 31; Finnhub dates them by calendar.
  const oracle: FinancialsData = {
    ...fa,
    years: [
      { label: "Q4 FY2026", end: "2026-05-31" },
      { label: "Q1 FY2027", end: "2026-08-31" },
      { label: "Q2 FY2027", end: "2026-11-30" },
    ],
    sections: fa.sections.map((s) => ({ ...s, rows: s.rows.map((r) => ({ ...r, values: r.values.slice(-3) })) })),
  };
  const data = buildExplainer(
    oracle,
    [{ period: "2026-12-31", actual: 1.6, estimate: 1.5 }],
    [],
    [{ label: "FY2025", value: 0, partial: false }],
  )!;
  const scene = (kind: string) => data.scenes.find((s) => s.kind === kind)!;

  it("dates the beat by the company's quarter end, not the calendar quarter", () => {
    expect(scene("beat").caption).toContain("the quarter ending November 30, 2026");
    expect(scene("beat").caption).not.toContain("December 31");
  });

  it("says when acquisitions aren't reported for the latest years", () => {
    expect(scene("deals").caption).toContain("paid no cash for other businesses in FY2025");
    expect(scene("deals").caption).toContain("for FY2026 and later don't report this figure");
  });

  it("leaves the date out when no filed quarter matches the estimate", () => {
    const far = buildExplainer(oracle, [{ period: "2027-06-30", actual: 1, estimate: 1 }], [], [])!;
    expect(far.scenes.find((s) => s.kind === "beat")!.caption).toContain("for the latest quarter");
  });
});

describe("completed deals", () => {
  it("keeps recent 8-Ks with item 2.01", () => {
    const deals = completedDeals(
      789019,
      {
        form: ["8-K", "8-K", "10-Q", "8-K"],
        filingDate: ["2025-10-13", "2025-11-01", "2025-10-20", "2020-01-01"],
        items: ["2.01,9.01", "5.02", "", "2.01"],
        accessionNumber: ["0001193125-25-255762", "x", "y", "z"],
        primaryDocument: ["d8k.htm", "a.htm", "b.htm", "c.htm"],
      },
      "2026-12-17",
    );
    expect(deals).toEqual([
      {
        date: "2025-10-13",
        url: "https://www.sec.gov/Archives/edgar/data/789019/000119312525255762/d8k.htm",
      },
    ]);
  });
});
