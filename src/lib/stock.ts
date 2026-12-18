// The extra parts of the stock page (DES): EPS results against estimates,
// recent insider buys and sells, and each quarter's income statement as a
// flow from revenue to profit. Pure functions, shared by server and browser.

import type { EarningsSurprise } from "./explainer";
import type { QuarterSeries } from "./financials";

export interface EpsResult {
  /** Quarter end, "2026-09-30". */
  period: string;
  /** "Q3 '26". */
  label: string;
  actual: number | null;
  estimate: number | null;
}

export interface InsiderTrade {
  date: string;
  name: string;
  kind: "BUY" | "SELL";
  shares: number;
  /** Dollars, from shares × price; null when the price is missing. */
  value: number | null;
}

/** One quarter of the income statement, as the flow chart draws it. */
export interface IncomeFlow {
  /** "Q3 FY2026". */
  label: string;
  revenue: number;
  grossProfit: number;
  costOfRevenue: number;
  /** Null when the company doesn't report it. */
  rnd: number | null;
  /** Operating costs other than R&D (selling, general, admin, ...). */
  otherOpex: number | null;
  operatingIncome: number | null;
  tax: number | null;
  netIncome: number | null;
  /** Interest and other items between operating profit, tax and net profit. */
  interestAndOther: number | null;
}

export interface StockPageData {
  symbol: string;
  /** Oldest first; null when the source couldn't be reached. */
  eps: EpsResult[] | null;
  insiders: InsiderTrade[] | null;
  income: IncomeFlow[] | null;
  /** Why a part is missing, when it is. */
  notes: { eps?: string; insiders?: string; income?: string };
}

/** Finnhub's quarter fields, when present: fiscal quarter and year. */
type RawEps = EarningsSurprise & { quarter?: number; year?: number };

/** Finnhub /stock/earnings → oldest first, labelled "Q3 '26". */
export function buildEpsResults(raw: RawEps[]): EpsResult[] {
  return raw
    .filter((r) => r.period && (r.actual !== null || r.estimate !== null))
    .sort((a, b) => a.period.localeCompare(b.period))
    .map((r) => {
      const [y, m] = r.period.split("-").map(Number);
      const quarter = r.quarter ?? Math.ceil(m / 3);
      const year = r.year ?? y;
      return {
        period: r.period,
        label: `Q${quarter} '${String(year).slice(-2)}`,
        actual: r.actual ?? null,
        estimate: r.estimate ?? null,
      };
    });
}

/** Alpha Vantage's quarters (newest first, numbers as text) → the last `count`, oldest first. */
export function buildEpsHistory(
  raw: { fiscalDateEnding: string; reportedEPS?: string; estimatedEPS?: string }[],
  count = 16,
): EpsResult[] {
  const number = (v: string | undefined) => {
    const n = v === undefined || v === "None" || v === "" ? NaN : Number(v);
    return Number.isFinite(n) ? n : null;
  };
  return buildEpsResults(
    raw.map((q) => ({ period: q.fiscalDateEnding, actual: number(q.reportedEPS), estimate: number(q.estimatedEPS) })),
  ).slice(-count);
}

interface RawInsider {
  name: string;
  change: number;
  transactionDate: string;
  transactionCode: string;
  transactionPrice?: number;
}

/**
 * Open-market buys (code P) and sells (code S), newest first. Awards,
 * option exercises, gifts and tax withholding are left out: they aren't
 * decisions to buy or sell. A sale filled in several lots on one day is one row.
 */
export function pickInsiderTrades(raw: RawInsider[], limit = 10): InsiderTrade[] {
  const rows = new Map<string, InsiderTrade>();
  for (const t of raw) {
    if ((t.transactionCode !== "P" && t.transactionCode !== "S") || t.change === 0) continue;
    const kind = t.transactionCode === "P" ? "BUY" : "SELL";
    const shares = Math.abs(t.change);
    const value = t.transactionPrice ? shares * t.transactionPrice : null;
    const key = `${t.transactionDate}|${t.name}|${kind}`;
    const row = rows.get(key);
    if (row) {
      row.shares += shares;
      row.value = row.value === null || value === null ? null : row.value + value;
    } else {
      rows.set(key, { date: t.transactionDate, name: t.name, kind, shares, value });
    }
  }
  return [...rows.values()].sort((a, b) => b.date.localeCompare(a.date)).slice(0, limit);
}

/** The last `count` quarters that have revenue and gross profit, oldest first. */
export function buildIncomeFlows(q: QuarterSeries, count = 8): IncomeFlow[] {
  const s = q.series;
  const flows: IncomeFlow[] = [];
  q.labels.forEach((label, i) => {
    const revenue = s.revenue[i];
    const grossProfit = s.grossProfit[i];
    if (revenue === null || grossProfit === null || revenue <= 0) return;
    const operatingIncome = s.operatingIncome[i];
    const tax = s.tax[i];
    const netIncome = s.netIncome[i];
    const opex = operatingIncome === null ? null : grossProfit - operatingIncome;
    const rnd = s.rnd[i];
    const usableRnd = rnd !== null && opex !== null && rnd > 0 && rnd <= opex ? rnd : null;
    flows.push({
      label,
      revenue,
      grossProfit,
      costOfRevenue: revenue - grossProfit,
      rnd: usableRnd,
      otherOpex: opex === null ? null : opex - (usableRnd ?? 0),
      operatingIncome,
      tax,
      netIncome,
      interestAndOther:
        operatingIncome !== null && tax !== null && netIncome !== null
          ? operatingIncome - tax - netIncome
          : null,
    });
  });
  return flows.slice(-count);
}

/** "$28.0B", "$718.0M", "−$12.5M". */
export function shortMoney(value: number): string {
  const sign = value < 0 ? "−" : "";
  const abs = Math.abs(value);
  if (abs >= 1e12) return `${sign}$${(abs / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `${sign}$${(abs / 1e9).toFixed(1)}B`;
  if (abs >= 1e6) return `${sign}$${(abs / 1e6).toFixed(1)}M`;
  if (abs >= 1e3) return `${sign}$${(abs / 1e3).toFixed(1)}K`;
  return `${sign}$${abs.toFixed(0)}`;
}
