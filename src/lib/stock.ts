// The extra parts of the stock page (DES): EPS results against estimates,
// recent insider buys and sells, and each quarter's income statement as a
// flow from revenue to profit. Pure functions, shared by server and browser.

import type { EarningsSurprise } from "./explainer";
import type { QuarterSeries } from "./financials";
import { calendarQuarter } from "./projection";

export interface EpsResult {
  /** Quarter end, "2026-09-30". */
  period: string;
  /** "Q3 '26". */
  label: string;
  actual: number | null;
  estimate: number | null;
  /** The day the results were announced, "2026-12-09", when known. */
  reported?: string;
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
  /** Null when the company doesn't report gross profit or its cost of sales (Oracle). */
  grossProfit: number | null;
  costOfRevenue: number | null;
  /** Null when the company doesn't report it. */
  rnd: number | null;
  /** Operating costs other than R&D (selling, general, admin, ...). */
  otherOpex: number | null;
  operatingIncome: number | null;
  tax: number | null;
  netIncome: number | null;
  /** Interest and other items between operating profit, tax and net profit. */
  interestAndOther: number | null;
  /** True for an announced quarter taken from Alpha Vantage before its SEC filing. */
  early?: boolean;
}

export interface StockPageData {
  symbol: string;
  /** Oldest first; null when the source couldn't be reached. */
  eps: EpsResult[] | null;
  insiders: InsiderTrade[] | null;
  income: IncomeFlow[] | null;
  /** Why a part is missing, when it is. */
  notes: { eps?: string; insiders?: string; income?: string };
  /** A line under the income flow: the newest quarter is announced but not filed yet. */
  incomeNote?: string;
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
  raw: { fiscalDateEnding: string; reportedDate?: string; reportedEPS?: string; estimatedEPS?: string }[],
  count = 16,
): EpsResult[] {
  const reported = new Map(raw.map((q) => [q.fiscalDateEnding, q.reportedDate]));
  return buildEpsResults(
    raw.map((q) => ({ period: q.fiscalDateEnding, actual: avNumber(q.reportedEPS), estimate: avNumber(q.estimatedEPS) })),
  )
    .slice(-count)
    .map((r) => {
      const day = reported.get(r.period);
      return day && /^\d{4}-\d{2}-\d{2}$/.test(day) ? { ...r, reported: day } : r;
    });
}

/**
 * The EPS chart's quarters, only with numbers that can be trusted: the last four from
 * Finnhub (they match the companies' own adjusted EPS), older ones only from `checked`,
 * the list checked by hand against the company's releases (src/data/checked-eps.json).
 * Alpha Vantage's history gives the older estimates and the announcement days, never the
 * EPS itself: it had Celsius's at −$0.30 where the company reported $0.42.
 * A stock without a checked list shows only Finnhub's quarters; with one, an older quarter
 * missing from the list stays in place with an empty result.
 */
export function trustedEps(
  history: EpsResult[],
  recent: EpsResult[],
  checked: Record<string, number> | undefined,
  count = 16,
): EpsResult[] {
  const quarter = (r: { period: string }) => calendarQuarter(r.period);
  const newest = recent
    .filter((r) => r.actual !== null)
    .map((r) => {
      // Alpha Vantage has the company's real quarter end (Oracle: Nov 30, not Dec 31).
      const h = history.find((x) => quarter(x) === quarter(r));
      return h ? { ...h, actual: r.actual, estimate: r.estimate ?? h.estimate } : r;
    });
  if (!checked) return newest.slice(-count);

  const checkedFor = new Map(Object.entries(checked).map(([end, eps]) => [calendarQuarter(end), eps]));
  // After a stock split Finnhub's numbers all change and the list is out of date: don't mix them.
  const both = newest.filter((r) => checkedFor.has(quarter(r)));
  const differ = both.filter((r) => Math.abs(r.actual! - checkedFor.get(quarter(r))!) > 0.015);
  if (differ.length > both.length / 2) return newest.slice(-count);

  const first = newest[0] ? quarter(newest[0]) : Infinity;
  const older = history
    .filter((h) => quarter(h) < first)
    .map((h) => ({ ...h, actual: checkedFor.get(quarter(h)) ?? null }));
  return [...older, ...newest].slice(-count);
}

/** Alpha Vantage's numbers come as text, "None" when missing. */
function avNumber(v: string | undefined): number | null {
  const n = v === undefined || v === "None" || v === "" ? NaN : Number(v);
  return Number.isFinite(n) ? n : null;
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

interface IncomeNumbers {
  revenue: number | null;
  grossProfit: number | null;
  operatingIncome: number | null;
  rnd: number | null;
  tax: number | null;
  netIncome: number | null;
}

/**
 * One quarter's flow; null without revenue, or without both gross profit and
 * operating profit. Without gross profit, operating costs include the cost of sales.
 */
function makeFlow(label: string, n: IncomeNumbers): IncomeFlow | null {
  const { revenue, grossProfit, operatingIncome, tax, netIncome, rnd } = n;
  if (revenue === null || revenue <= 0 || (grossProfit === null && operatingIncome === null)) return null;
  const top = grossProfit ?? revenue;
  const opex = operatingIncome === null ? null : top - operatingIncome;
  const usableRnd = rnd !== null && opex !== null && rnd > 0 && rnd <= opex ? rnd : null;
  return {
    label,
    revenue,
    grossProfit,
    costOfRevenue: grossProfit === null ? null : revenue - grossProfit,
    rnd: usableRnd,
    otherOpex: opex === null ? null : opex - (usableRnd ?? 0),
    operatingIncome,
    tax,
    netIncome,
    interestAndOther:
      operatingIncome !== null && tax !== null && netIncome !== null ? operatingIncome - tax - netIncome : null,
  };
}

/** The last `count` quarters that have revenue and gross or operating profit, oldest first. */
export function buildIncomeFlows(q: QuarterSeries, count = 8): IncomeFlow[] {
  const s = q.series;
  const flows: IncomeFlow[] = [];
  q.labels.forEach((label, i) => {
    const flow = makeFlow(label, {
      revenue: s.revenue[i],
      grossProfit: s.grossProfit[i],
      operatingIncome: s.operatingIncome[i],
      rnd: s.rnd[i],
      tax: s.tax[i],
      netIncome: s.netIncome[i],
    });
    if (flow) flows.push(flow);
  });
  return flows.slice(-count);
}

const DAY = 24 * 60 * 60 * 1000;
const daysBetween = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / DAY;

/**
 * The newest quarter whose results are announced (EPS reported) but whose
 * quarter ends well after the last quarter in the SEC filings: the company
 * has put out its numbers, the filing hasn't come yet.
 */
export function announcedNotFiled(eps: EpsResult[] | null, lastFiledEnd: string | undefined): EpsResult | null {
  if (!eps || !lastFiledEnd) return null;
  const newest = [...eps].reverse().find((r) => r.actual !== null);
  if (!newest || daysBetween(lastFiledEnd, newest.period) < 45) return null;
  return newest;
}

/** "Q3 FY2026" → "Q4 FY2026"; "Q4 FY2026" → "Q1 FY2027". */
export function nextQuarterLabel(label: string): string | null {
  const m = /^Q([1-4]) FY(\d{4})$/.exec(label);
  if (!m) return null;
  const q = Number(m[1]);
  const year = Number(m[2]);
  return q === 4 ? `Q1 FY${year + 1}` : `Q${q + 1} FY${year}`;
}

/** Alpha Vantage's statement for the quarter ending near `period`, as a flow. */
export function earlyIncomeFlow(
  reports: {
    fiscalDateEnding: string;
    totalRevenue?: string;
    grossProfit?: string;
    costOfRevenue?: string;
    researchAndDevelopment?: string;
    operatingIncome?: string;
    incomeTaxExpense?: string;
    netIncome?: string;
  }[],
  period: string,
  label: string,
): IncomeFlow | null {
  const r = reports.find((x) => Math.abs(daysBetween(x.fiscalDateEnding, period)) <= 10);
  if (!r) return null;
  const revenue = avNumber(r.totalRevenue);
  const cost = avNumber(r.costOfRevenue);
  const gross = avNumber(r.grossProfit) ?? (revenue !== null && cost !== null ? revenue - cost : null);
  const flow = makeFlow(label, {
    revenue,
    grossProfit: gross,
    operatingIncome: avNumber(r.operatingIncome),
    rnd: avNumber(r.researchAndDevelopment),
    tax: avNumber(r.incomeTaxExpense),
    netIncome: avNumber(r.netIncome),
  });
  return flow && { ...flow, early: true };
}

/**
 * Names EPS quarters the way the company does ("Q2 FY27"), from the fiscal
 * quarters in its SEC filings: Oracle's quarter ending in November is Q2 of
 * its next fiscal year, not calendar Q4. Quarters newer than the filings
 * count on from the last one; quarters with no match keep their name.
 */
export function fiscalEpsLabels(eps: EpsResult[], ends: string[], labels: string[]): EpsResult[] {
  const lastEnd = ends.at(-1);
  const short = (label: string) => label.replace(/FY\d{2}(\d{2})$/, "FY$1");
  return eps.map((r) => {
    const i = ends.findIndex((end) => Math.abs(daysBetween(end, r.period)) <= 10);
    if (i >= 0) return { ...r, label: short(labels[i]) };
    if (!lastEnd || r.period < lastEnd) return r;
    let label: string | null = labels.at(-1) ?? null;
    for (let n = Math.round(daysBetween(lastEnd, r.period) / 91); n > 0 && label; n--) label = nextQuarterLabel(label);
    return label ? { ...r, label: short(label) } : r;
  });
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "Q4 FY2026 was announced Dec 9. Its full income statement comes with the annual report, usually 4–6 weeks later." */
export function waitingNote(label: string, reported?: string): string {
  const [, m, d] = reported?.split("-").map(Number) ?? [];
  const announced = m && d ? `${label} was announced ${MONTHS[m - 1]} ${d}.` : `${label} has been announced.`;
  const filing = label.startsWith("Q4")
    ? "the annual report, usually 4–6 weeks later"
    : "the quarterly report, usually 2–4 weeks later";
  return `${announced} Its full income statement comes with ${filing}.`;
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
