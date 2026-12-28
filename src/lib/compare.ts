// COMP (Compare): the same measures for up to three stocks side by side,
// worked out from quarterly SEC figures and today's price.
// Pure functions, shared by the server and the browser.

import { annualGrowth, before, change, divide, last, minus, trailing, type Series } from "./charts";
import type { QuarterSeries } from "./financials";

export type CompareKey =
  | "pe"
  | "epsGrowthTtm"
  | "epsGrowth3y"
  | "revenueGrowthTtm"
  | "revenueGrowth3y"
  | "grossMargin"
  | "netMargin"
  | "ps"
  | "epsGrowthLastYear"
  | "epsGrowthQuarter"
  | "revenueGrowthLastYear"
  | "revenueGrowthQuarter"
  | "peg"
  | "roe"
  | "pb"
  | "pfcf"
  | "fcfYield"
  | "dividendYield"
  | "payoutRatio";

export interface CompareRow {
  key: CompareKey;
  label: string;
  format: "times" | "percent";
  help: string;
  /** What's usual, shown beside the three stocks. */
  typical: string;
}

export interface CompareGroup {
  section: "Mandatory metrics" | "Advanced metrics";
  /** The colour band behind the group. */
  tone: "gold" | "rust" | "teal";
  rows: CompareRow[];
}

export const COMPARE_GROUPS: CompareGroup[] = [
  {
    section: "Mandatory metrics",
    tone: "gold",
    rows: [
      {
        key: "pe",
        label: "TTM PE",
        format: "times",
        help: "Share price ÷ earnings per share over the last 12 months. Blank when the company lost money.",
        typical: "Many stocks trade at 20-28",
      },
    ],
  },
  {
    section: "Mandatory metrics",
    tone: "rust",
    rows: [
      {
        key: "epsGrowthTtm",
        label: "TTM EPS growth",
        format: "percent",
        help: "Earnings per share over the last 12 months against the 12 months before.",
        typical: "Many stocks trade at 8-12%",
      },
      {
        key: "epsGrowth3y",
        label: "3 year EPS growth (a year)",
        format: "percent",
        help: "How fast 12-month earnings per share grew each year, on average, over the last three years.",
        typical: "Many stocks trade at 8-12%",
      },
    ],
  },
  {
    section: "Mandatory metrics",
    tone: "teal",
    rows: [
      {
        key: "revenueGrowthTtm",
        label: "TTM revenue growth",
        format: "percent",
        help: "Revenue over the last 12 months against the 12 months before.",
        typical: "Many stocks trade at 4.5-6.5%",
      },
      {
        key: "revenueGrowth3y",
        label: "3 year revenue growth (a year)",
        format: "percent",
        help: "How fast 12-month revenue grew each year, on average, over the last three years.",
        typical: "Many stocks trade at 4.5-6.5%",
      },
    ],
  },
  {
    section: "Mandatory metrics",
    tone: "gold",
    rows: [
      {
        key: "grossMargin",
        label: "Gross margin",
        format: "percent",
        help: "Of each sales dollar over the last 12 months, what's left after the cost of making the product.",
        typical: "Many stocks trade at 40-49%",
      },
      {
        key: "netMargin",
        label: "Net margin",
        format: "percent",
        help: "Of each sales dollar over the last 12 months, what's left as profit.",
        typical: "Many stocks trade at 8-12%",
      },
      {
        key: "ps",
        label: "TTM P/S ratio",
        format: "times",
        help: "Market value ÷ revenue over the last 12 months.",
        typical: "Many stocks trade at 1.8-2.6",
      },
    ],
  },
  {
    section: "Advanced metrics",
    tone: "rust",
    rows: [
      {
        key: "epsGrowthLastYear",
        label: "Last year EPS growth",
        format: "percent",
        help: "Earnings per share in the last full fiscal year against the year before.",
        typical: "Many stocks trade at 8-12%",
      },
      {
        key: "epsGrowthQuarter",
        label: "Current quarter EPS growth",
        format: "percent",
        help: "The latest quarter's earnings per share against the same quarter a year before.",
        typical: "Many stocks trade at 8-12%",
      },
    ],
  },
  {
    section: "Advanced metrics",
    tone: "teal",
    rows: [
      {
        key: "revenueGrowthLastYear",
        label: "Last year rev growth",
        format: "percent",
        help: "Revenue in the last full fiscal year against the year before.",
        typical: "Many stocks trade at 4.5-6.5%",
      },
      {
        key: "revenueGrowthQuarter",
        label: "Current quarter rev growth",
        format: "percent",
        help: "The latest quarter's revenue against the same quarter a year before.",
        typical: "Many stocks trade at 4.5-6.5%",
      },
    ],
  },
  {
    section: "Advanced metrics",
    tone: "gold",
    rows: [
      {
        key: "peg",
        label: "PEG ratio",
        format: "times",
        help: "P/E ÷ yearly EPS growth (the 3-year average). Around 1 means the price matches the growth; under 1 can be cheap for the growth.",
        typical: "Many stocks trade at 1-2",
      },
      {
        key: "roe",
        label: "Return on equity",
        format: "percent",
        help: "12-month profit as a % of shareholders' equity: how hard the owners' money works.",
        typical: "Many stocks trade at 10-20%",
      },
      {
        key: "pb",
        label: "Price to book",
        format: "times",
        help: "Market value ÷ shareholders' equity (what the company owns minus what it owes).",
        typical: "Many stocks trade at 2-4",
      },
      {
        key: "pfcf",
        label: "Price to free cash flow",
        format: "times",
        help: "Market value ÷ free cash flow over the last 12 months.",
        typical: "Many stocks trade at 15-25",
      },
      {
        key: "fcfYield",
        label: "Free cash flow yield",
        format: "percent",
        help: "Free cash flow over the last 12 months as a % of market value.",
        typical: "Many stocks trade at 4-6%",
      },
      {
        key: "dividendYield",
        label: "Dividend yield",
        format: "percent",
        help: "Dividends paid over the last 12 months as a % of market value.",
        typical: "Many stocks trade at 1-2%",
      },
      {
        key: "payoutRatio",
        label: "Dividend payout ratio",
        format: "percent",
        help: "Dividends paid as a % of profit over the last 12 months.",
        typical: "Many stocks trade at 30-60%",
      },
    ],
  },
];

/** One stock's column. */
export interface CompareStock {
  symbol: string;
  name: string | null;
  metrics: Partial<Record<CompareKey, number | null>>;
  /** Why this stock couldn't be compared, if it couldn't. */
  error?: string;
}

const positive = (v: number | null) => (v !== null && v > 0 ? v : null);
const ratio = (a: number | null, b: number | null) => (a === null || b === null || b <= 0 ? null : a / b);

/** The last full fiscal year's total against the year before, from quarters labelled "Q4 FY…". */
function lastYearGrowth(labels: string[], values: Series): number | null {
  const sums = trailing(values);
  for (let i = labels.length - 1; i >= 4; i--) {
    if (labels[i].startsWith("Q4") && sums[i] !== null) return change(sums[i - 4], sums[i]);
  }
  return null;
}

/** Every compare measure for one company at today's price. */
export function compareMetrics(q: QuarterSeries, price: number | null): Record<CompareKey, number | null> {
  const s = q.series;
  const eps = trailing(s.eps);
  const revenue = trailing(s.revenue);
  const netIncome = trailing(s.netIncome);
  const fcf = trailing(minus(s.operatingCashFlow, s.capex));
  // A blank newest quarter means no dividend: an old one that stopped doesn't count.
  const dividends = trailing(s.dividends).at(-1) ?? 0;
  const shares = last(s.shares);
  const marketCap = price !== null && shares !== null ? price * shares : null;
  const lastEps = last(eps);
  const pe = price !== null ? ratio(price, positive(lastEps)) : null;
  const epsGrowth3y = annualGrowth(before(eps, 12), lastEps, 3);
  const pct = (a: number | null, b: number | null) => {
    const r = ratio(a, b);
    return r === null ? null : r * 100;
  };

  return {
    pe,
    epsGrowthTtm: change(before(eps, 4), lastEps),
    epsGrowth3y,
    revenueGrowthTtm: change(before(revenue, 4), last(revenue)),
    revenueGrowth3y: annualGrowth(before(revenue, 12), last(revenue), 3),
    // The newest quarter's or nothing: Kinder Morgan stopped filing gross profit in 2022.
    grossMargin: divide(trailing(s.grossProfit), revenue, true).at(-1) ?? null,
    netMargin: last(divide(netIncome, revenue, true)),
    ps: ratio(marketCap, last(revenue)),
    epsGrowthLastYear: q.years ? change(q.years.eps[0], q.years.eps[1]) : lastYearGrowth(q.labels, s.eps),
    epsGrowthQuarter: change(before(s.eps, 4), last(s.eps)),
    revenueGrowthLastYear: q.years ? change(q.years.revenue[0], q.years.revenue[1]) : lastYearGrowth(q.labels, s.revenue),
    revenueGrowthQuarter: change(before(s.revenue, 4), last(s.revenue)),
    peg: pe !== null ? ratio(pe, positive(epsGrowth3y)) : null,
    roe: pct(last(netIncome), last(s.equity)),
    pb: ratio(marketCap, last(s.equity)),
    pfcf: ratio(marketCap, positive(last(fcf))),
    fcfYield: pct(last(fcf), marketCap),
    dividendYield: pct(dividends, marketCap),
    payoutRatio: pct(dividends, positive(last(netIncome))),
  };
}
