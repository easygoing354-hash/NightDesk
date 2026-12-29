// The CH (Charts) screen's numbers: quarterly figures from SEC filings plus
// prices, and the measures worked out from them (trailing 12 months,
// margins, P/E, returns…). Pure functions, shared by server and browser.

import type { QuarterSeriesKey } from "./financials";

export type Series = (number | null)[];

/** What /api/charts/AAPL returns. */
export interface ChartsData {
  symbol: string;
  name: string;
  /** Quarter end dates and labels ("Q3 FY2026"), oldest first. */
  ends: string[];
  labels: string[];
  series: Record<QuarterSeriesKey, Series>;
  /** The closing price on (or just before) each quarter end; null without price history. */
  prices: Series;
  /** The latest close, for today's P/E and yields. */
  price: number | null;
  /** The last close of the previous calendar year, for the year-to-date change. */
  yearStartPrice: number | null;
}

/** How many quarters the charts show (five years); earlier ones only feed the 12-month sums. */
export const SHOWN_QUARTERS = 20;

/** Sum of each quarter and the three before it; null when any is missing. */
export function trailing(values: Series): Series {
  return values.map((_, i) => {
    if (i < 3) return null;
    const four = values.slice(i - 3, i + 1);
    return four.every((v) => v !== null) ? four.reduce((a, b) => a! + b!, 0) : null;
  });
}

/** a ÷ b for each quarter (× 100 with `percent`); null when either is missing or b is 0. */
export function divide(a: Series, b: Series, percent = false): Series {
  return a.map((x, i) => {
    const y = b[i];
    if (x === null || y === null || y === 0) return null;
    return percent ? (x / y) * 100 : x / y;
  });
}

export function plus(a: Series, b: Series): Series {
  return a.map((x, i) => (x === null && b[i] === null ? null : (x ?? 0) + (b[i] ?? 0)));
}

export function minus(a: Series, b: Series): Series {
  return a.map((x, i) => (x === null ? null : x - (b[i] ?? 0)));
}

export const last = (values: Series): number | null => {
  for (let i = values.length - 1; i >= 0; i--) if (values[i] !== null) return values[i];
  return null;
};

/** The value `quarters` before the last reported one. */
export function before(values: Series, quarters: number): number | null {
  for (let i = values.length - 1; i >= 0; i--) {
    if (values[i] !== null) return i - quarters >= 0 ? values[i - quarters] : null;
  }
  return null;
}

/** Percent change from `from` to `to`; null when it can't be told. */
export function change(from: number | null, to: number | null): number | null {
  if (from === null || to === null || from === 0 || Math.sign(from) !== Math.sign(to)) return null;
  return ((to - from) / Math.abs(from)) * 100;
}

/** Yearly growth rate over `years`; null unless both ends are positive. */
export function annualGrowth(from: number | null, to: number | null, years: number): number | null {
  if (from === null || to === null || from <= 0 || to <= 0) return null;
  return ((to / from) ** (1 / years) - 1) * 100;
}

export function median(values: Series): number | null {
  const sorted = values.filter((v): v is number => v !== null).sort((a, b) => a - b);
  if (sorted.length === 0) return null;
  const mid = sorted.length / 2;
  return sorted.length % 2 ? sorted[Math.floor(mid)] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** Ratio of two sums over the last `quarters` quarters (e.g. a 3-year average margin), in percent. */
export function averageRatio(a: Series, b: Series, quarters: number): number | null {
  let top = 0;
  let bottom = 0;
  let count = 0;
  for (let i = a.length - 1; i >= 0 && count < quarters; i--) {
    if (a[i] === null || b[i] === null) continue;
    top += a[i]!;
    bottom += b[i]!;
    count++;
  }
  return count === 0 || bottom === 0 ? null : (top / bottom) * 100;
}

/** Price ÷ a per-share figure, only when that figure is positive (a loss has no P/E). */
export function multiple(prices: Series, perShare: Series): Series {
  return prices.map((p, i) => {
    const e = perShare[i];
    return p === null || e === null || e <= 0 ? null : p / e;
  });
}

/** Each quarter end's closing price from daily bars (oldest or newest first). */
export function pricesAt(ends: string[], bars: { date: string; close: number }[]): Series {
  const sorted = [...bars].sort((a, b) => a.date.localeCompare(b.date));
  if (sorted.length === 0) return ends.map(() => null);
  return ends.map((end) => {
    // Before the history starts there is no price.
    if (end < sorted[0].date) return null;
    let found: number | null = null;
    for (const bar of sorted) {
      if (bar.date > end) break;
      found = bar.close;
    }
    return found;
  });
}

/** Everything the charts draw, worked out from the quarterly figures and prices. */
export function deriveCharts(d: ChartsData) {
  const s = d.series;
  const fcf = minus(s.operatingCashFlow, s.capex);
  const debt = plus(s.debtCurrent, s.debtLong);
  const liquidity = plus(s.cash, s.securities);
  const ttm = {
    revenue: trailing(s.revenue),
    netIncome: trailing(s.netIncome),
    operatingIncome: trailing(s.operatingIncome),
    eps: trailing(s.eps),
    fcf: trailing(fcf),
    operatingCashFlow: trailing(s.operatingCashFlow),
    capex: trailing(s.capex),
    rnd: trailing(s.rnd),
    dividends: trailing(s.dividends),
    buybacks: trailing(s.buybacks),
  };
  const fcfPerShare = divide(ttm.fcf, s.shares);
  const lastShares = last(s.shares);
  const marketCap = d.price !== null && lastShares !== null ? d.price * lastShares : null;
  const pe = multiple(d.prices, ttm.eps);
  const pfcf = multiple(d.prices, fcfPerShare);
  const currentPe = d.price !== null && last(ttm.eps)! > 0 ? d.price / last(ttm.eps)! : null;
  const lastFcfPerShare = last(fcfPerShare);
  const currentPfcf = d.price !== null && lastFcfPerShare !== null && lastFcfPerShare > 0 ? d.price / lastFcfPerShare : null;
  // Return on invested capital: operating profit after a 21% tax, over the
  // money shareholders and lenders have put in, less the cash held.
  // Debt that was there in the last two years but isn't in this quarter's filing is unknown, not zero.
  const debtUnknown = debt.map((v, i) => v === null && debt.slice(Math.max(0, i - 8), i).some((x) => x !== null && x > 0));
  const investedCapital = s.equity.map((e, i) =>
    e === null || debtUnknown[i] ? null : e + (debt[i] ?? 0) - (s.cash[i] ?? 0),
  );
  const yieldOf = (value: number | null) =>
    value === null || marketCap === null || marketCap === 0 ? null : (value / marketCap) * 100;

  return {
    fcf,
    debt,
    debtUnknown: debtUnknown.at(-1) ?? false,
    liquidity,
    ttm,
    fcfPerShare,
    marketCap,
    margins: {
      gross: divide(s.grossProfit, s.revenue, true),
      operating: divide(s.operatingIncome, s.revenue, true),
      fcf: divide(fcf, s.revenue, true),
      net: divide(s.netIncome, s.revenue, true),
    },
    averageMargins: {
      gross: averageRatio(s.grossProfit, s.revenue, 12),
      operating: averageRatio(s.operatingIncome, s.revenue, 12),
      fcf: averageRatio(fcf, s.revenue, 12),
      net: averageRatio(s.netIncome, s.revenue, 12),
    },
    pe,
    pfcf,
    currentPe,
    currentPfcf,
    peMedian: median(pe.slice(-16)),
    pfcfMedian: median(pfcf.slice(-16)),
    fcfYield: yieldOf(last(ttm.fcf)),
    fcfGrowth3y: annualGrowth(before(ttm.fcf, 12), last(ttm.fcf), 3),
    operatingCashGrowth3y: annualGrowth(before(ttm.operatingCashFlow, 12), last(ttm.operatingCashFlow), 3),
    workingCapital: minus(s.currentAssets, s.currentLiabilities),
    currentRatio: divide(s.currentAssets, s.currentLiabilities),
    roe: divide(ttm.netIncome, s.equity, true),
    roa: divide(ttm.netIncome, s.assets, true),
    roic: divide(
      ttm.operatingIncome.map((v) => (v === null ? null : v * 0.79)),
      investedCapital.map((v) => (v !== null && v > 0 ? v : null)),
      true,
    ),
    returned: plus(s.buybacks, s.dividends),
    buybackYield: yieldOf(last(ttm.buybacks)),
    dividendYield: yieldOf(last(ttm.dividends)),
    capexIntensity: divide(s.capex, s.revenue, true),
    rndIntensity: divide(s.rnd, s.revenue, true),
  };
}
