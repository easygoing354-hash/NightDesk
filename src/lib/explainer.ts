// EXP: an animated explainer of a company's latest quarterly report, scene by
// scene, in plain words: revenue, where the money went, margins, whether it
// beat analysts' estimates, cash, the trend, and buying other companies.
// Pure functions (no network), so they can be tested.

import { formatBig } from "./des";
import type { FinancialsData, YearTotal } from "./financials";

/** A bar that adds to or takes from the running total, or shows a total. */
export interface Step {
  label: string;
  value: number;
  total: boolean;
}

export type Scene =
  | {
      kind: "intro";
      title: string;
      caption: string;
      figures: { label: string; value: number; format: "money" | "perShare"; change: number | null }[];
    }
  | { kind: "growth"; title: string; caption: string; bars: { label: string; value: number }[] }
  | { kind: "steps"; title: string; caption: string; steps: Step[] }
  | {
      kind: "margins";
      title: string;
      caption: string;
      rows: { label: string; now: number; yearAgo: number | null }[];
      nowLabel: string;
      yearAgoLabel: string;
    }
  | {
      kind: "beat";
      title: string;
      caption: string;
      actual: number;
      estimate: number;
      verdict: "Beat" | "Miss" | "In line";
    }
  | {
      kind: "trend";
      title: string;
      caption: string;
      labels: string[];
      revenue: (number | null)[];
      netIncome: (number | null)[];
    }
  | {
      kind: "deals";
      title: string;
      caption: string;
      /** Cash paid for other businesses, per fiscal year (the current one so far). */
      years: YearTotal[];
      deals: Deal[];
    };

export interface Deal {
  date: string;
  url: string;
}

export interface ExplainerData {
  symbol: string;
  name: string;
  quarter: string;
  quarterEnd: string;
  scenes: Scene[];
}

/** One quarter's earnings per share, reported vs expected (the same source as the stock page's EPS chart). */
export interface EarningsSurprise {
  period: string;
  actual: number | null;
  estimate: number | null;
  /** The company's own fiscal year and quarter. */
  year?: number;
  quarter?: number;
}

const money = (v: number) => `${v < 0 ? "−" : ""}$${formatBig(Math.abs(v))}`;
const pct = (v: number) => `${Math.abs(v).toFixed(1)}%`;
const days = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / 86_400_000;

/** "2026-09-30" → "September 30, 2026". */
export function longDate(date: string): string {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** SEC writes many names in capitals: "MICROSOFT CORP" → "Microsoft Corp". */
export function niceName(name: string): string {
  if (name !== name.toUpperCase()) return name;
  return name
    .toLowerCase()
    .replace(/\b([a-z])/g, (c) => c.toUpperCase())
    .replace(/\b(Llc|Plc|Lp|Nv|Sa|Ag|Se)\b/g, (w) => w.toUpperCase());
}

function change(now: number | null, before: number | null): number | null {
  if (now === null || before === null || before === 0) return null;
  return ((now - before) / Math.abs(before)) * 100;
}

function upDown(c: number): string {
  if (Math.abs(c) < 0.05) return "flat";
  return c > 0 ? `up ${pct(c)}` : `down ${pct(c)}`;
}

/** Builds the scenes from quarterly statements (FA quarterly), EPS estimates and deal filings. */
export function buildExplainer(
  fa: FinancialsData,
  earnings: EarningsSurprise[],
  deals: Deal[],
  acquisitions: YearTotal[] = [],
): ExplainerData | null {
  const n = fa.years.length;
  if (n === 0) return null;
  const last = n - 1;
  const quarter = fa.years[last].label;
  const quarterEnd = fa.years[last].end;
  // The same quarter a year before (about 364 days earlier).
  const yearAgo = fa.years.findIndex((y) => Math.abs(days(y.end, quarterEnd) - 364) <= 20);
  const yearAgoLabel = yearAgo >= 0 ? fa.years[yearAgo].label : null;

  const rows = fa.sections.flatMap((s) => s.rows);
  const row = (label: string) => rows.find((r) => r.label === label)?.values ?? Array(n).fill(null);
  const at = (label: string, i: number): number | null => (i >= 0 ? row(label)[i] : null);
  const now = (label: string) => at(label, last);
  const before = (label: string) => at(label, yearAgo);
  const company = niceName(fa.name);

  const revenue = now("Revenue");
  const netIncome = now("Net income");
  const eps = now("EPS (diluted)");
  const scenes: Scene[] = [];

  // 1. The report at a glance.
  const figures = (
    [
      ["Revenue", revenue, "money", change(revenue, before("Revenue"))],
      ["Net income", netIncome, "money", change(netIncome, before("Net income"))],
      ["EPS (diluted)", eps, "perShare", change(eps, before("EPS (diluted)"))],
    ] as const
  )
    .filter(([, value]) => value !== null)
    .map(([label, value, format, c]) => ({ label, value: value!, format, change: c }));
  if (figures.length > 0) {
    scenes.push({
      kind: "intro",
      title: `${company} reported ${quarter}`,
      caption: `The quarter ended ${longDate(quarterEnd)}. These are the three numbers most people look at first: sales (revenue), profit (net income) and profit per share (EPS).${
        yearAgoLabel ? ` The small numbers compare with ${yearAgoLabel}, a year before.` : ""
      }`,
      figures,
    });
  }

  // 2. Sales compared with a year before.
  const revenueBefore = before("Revenue");
  if (revenue !== null && revenueBefore !== null && yearAgoLabel) {
    const c = change(revenue, revenueBefore)!;
    scenes.push({
      kind: "growth",
      title: c >= 0 ? "Sales grew" : "Sales shrank",
      caption: `${company} brought in ${money(revenue)} in ${quarter}, ${upDown(c)} from ${money(revenueBefore)} in ${yearAgoLabel}.`,
      bars: [
        { label: yearAgoLabel, value: revenueBefore },
        { label: quarter, value: revenue },
      ],
    });
  }

  // 3. Where the money went: from sales down to profit.
  const operating = now("Operating income");
  if (revenue !== null && operating !== null && netIncome !== null) {
    const gross = now("Gross profit");
    const steps: Step[] = [{ label: "Revenue", value: revenue, total: true }];
    if (gross !== null) {
      steps.push({ label: "Cost of what it sold", value: gross - revenue, total: false });
      steps.push({ label: "Gross profit", value: gross, total: true });
      steps.push({ label: "Running the business", value: operating - gross, total: false });
    } else {
      steps.push({ label: "Costs", value: operating - revenue, total: false });
    }
    steps.push({ label: "Operating income", value: operating, total: true });
    steps.push({ label: "Interest, tax, other", value: netIncome - operating, total: false });
    steps.push({ label: "Net income", value: netIncome, total: true });
    const kept = (netIncome / revenue) * 100;
    scenes.push({
      kind: "steps",
      title: "Where the money went",
      caption: `Start with ${money(revenue)} of sales. Take away what the products cost to make${
        gross !== null ? "" : " and to sell"
      }, then the cost of running the company (research, sales, offices), then interest and tax. ${
        netIncome >= 0
          ? `${money(netIncome)} is left as profit: ${kept.toFixed(0)} cents of every dollar of sales.`
          : `The result is a loss of ${money(-netIncome)}.`
      }`,
      steps,
    });
  }

  // 4. Margins: how much of each dollar of sales is kept, now and a year before.
  const marginRows = [
    ["Gross margin", "kept after making the product"],
    ["Operating margin", "kept after running the business"],
    ["Net margin", "kept as profit"],
  ]
    .map(([label]) => ({ label, now: now(label), yearAgo: before(label) }))
    .filter((r): r is { label: string; now: number; yearAgo: number | null } => r.now !== null);
  if (marginRows.length > 0) {
    const net = marginRows.find((r) => r.label === "Net margin");
    const shift = net && net.yearAgo !== null ? net.now - net.yearAgo : null;
    scenes.push({
      kind: "margins",
      title: "How much of each dollar it keeps",
      caption: `A margin is the share of sales left after costs. ${
        net ? `In ${quarter}, ${net.now.toFixed(1)} cents of every dollar of sales became profit` : ""
      }${
        shift !== null && yearAgoLabel
          ? `, ${Math.abs(shift) < 0.05 ? "the same as" : shift > 0 ? `${shift.toFixed(1)} cents more than` : `${(-shift).toFixed(1)} cents less than`} in ${yearAgoLabel}.`
          : "."
      }`,
      rows: marginRows,
      nowLabel: quarter,
      yearAgoLabel: yearAgoLabel ?? "",
    });
  }

  // 5. Beat or miss: reported EPS against analysts' average estimate.
  const latest = earnings
    .filter((e) => e.actual !== null && e.estimate !== null)
    .sort((a, b) => b.period.localeCompare(a.period))[0];
  if (latest) {
    const actual = latest.actual!;
    const estimate = latest.estimate!;
    const surprise = estimate !== 0 ? ((actual - estimate) / Math.abs(estimate)) * 100 : 0;
    const verdict = Math.abs(surprise) < 1 ? "In line" : surprise > 0 ? "Beat" : "Miss";
    // Finnhub names the quarter by calendar (Oracle's Nov 30 quarter comes as Dec 31),
    // so the date comes from the company's own filings: its quarter within a month and a half.
    const reportedQuarterEnd = fa.years
      .map((y) => y.end)
      .filter((end) => Math.abs(days(end, latest.period)) <= 46)
      .sort((a, b) => Math.abs(days(a, latest.period)) - Math.abs(days(b, latest.period)))[0];
    scenes.push({
      kind: "beat",
      title: verdict === "In line" ? "Right on expectations" : verdict === "Beat" ? "It beat expectations" : "It missed expectations",
      caption: `Before the report, analysts expected earnings of $${estimate.toFixed(2)} a share for ${
        reportedQuarterEnd ? `the quarter ending ${longDate(reportedQuarterEnd)}` : "the latest quarter"
      }. ${company} reported $${actual.toFixed(2)}${
        verdict === "In line" ? ", about what was expected" : `, ${pct(surprise)} ${surprise > 0 ? "above" : "below"} the estimate`
      }. Stocks often move more on this surprise than on the result itself. (Analysts' figures can leave out one-off items, so they can differ from the filing.)`,
      actual,
      estimate,
      verdict,
    });
  }

  // 6. Cash: what the business brought in, what it spent on buildings and equipment.
  const operatingCash = now("Operating cash flow");
  const capex = now("Capital spending");
  if (operatingCash !== null && capex !== null) {
    const free = operatingCash + capex;
    scenes.push({
      kind: "steps",
      title: "Cash in, cash out",
      caption: `Profit is an accounting number; cash is what lands in the bank. The business brought in ${money(operatingCash)} of cash and spent ${money(-capex)} on things that last, like factories, data centers and equipment. What's left, ${money(free)}, is free cash flow${
        free >= 0 ? ": money it can use to pay dividends, buy back shares, pay debt or buy companies." : ". Negative means it spent more than it brought in and had to use savings or borrow."
      }`,
      steps: [
        { label: "Cash from the business", value: operatingCash, total: true },
        { label: "Capital spending", value: capex, total: false },
        { label: "Free cash flow", value: free, total: true },
      ],
    });
  }

  // 7. The trend over the last eight quarters. Many companies are seasonal
  // (holiday quarters are bigger), so the last four quarters together are
  // compared with the four before.
  const revenueTrend = row("Revenue");
  if (revenueTrend.filter((v) => v !== null).length >= 3) {
    const first = revenueTrend.findIndex((v) => v !== null);
    const sum = (values: (number | null)[]) =>
      values.length === 4 && values.every((v) => v !== null) ? values.reduce<number>((a, v) => a + v!, 0) : null;
    const lastYear = sum(revenueTrend.slice(-4));
    const yearBefore = n >= 8 ? sum(revenueTrend.slice(-8, -4)) : null;
    const c = change(lastYear, yearBefore);
    scenes.push({
      kind: "trend",
      title: "The bigger picture",
      caption: `One quarter can mislead, so here are the last ${n - first}. Bars are sales; the line is profit.${
        c !== null && lastYear !== null
          ? ` Over the last four quarters sales added up to ${money(lastYear)}, ${upDown(c)} from the four quarters before.`
          : ""
      }`,
      labels: fa.years.map((y) => y.label),
      revenue: revenueTrend,
      netIncome: row("Net income"),
    });
  }

  // 8. Buying other companies.
  const paid = acquisitions.filter((y) => y.value > 0);
  const totalPaid = paid.reduce((sum, y) => sum + y.value, 0);
  // The last finished fiscal year: this one after a Q4, else the one before.
  const fiscal = /^Q(\d) FY(\d{4})$/.exec(quarter);
  const lastFullYear = fiscal ? Number(fiscal[2]) - (fiscal[1] === "4" ? 0 : 1) : null;
  const newestListed = acquisitions.length > 0 ? Number(/FY(\d{4})/.exec(acquisitions.at(-1)!.label)?.[1]) : null;
  const stale =
    lastFullYear !== null && newestListed !== null && newestListed < lastFullYear
      ? ` Its filings for FY${newestListed + 1} and later don't report this figure, so there's no newer number.`
      : "";
  scenes.push({
    kind: "deals",
    title: "Buying other companies",
    caption: `${
      acquisitions.length === 0
        ? `${company} doesn't list cash paid for other businesses as its own line, so any small purchases are folded into other spending.`
        : totalPaid > 0
          ? `${company} paid ${paid.map((y) => `${money(y.value)} in ${y.label}`).join(", ")} in cash for other businesses (after the cash those businesses held). Deals paid in shares aren't in these numbers.`
          : `${company} paid no cash for other businesses in ${acquisitions.map((y) => y.label).join(", ")}.`
    }${stale} ${
      deals.length > 0
        ? `It filed ${deals.length === 1 ? "one notice" : `${deals.length} notices`} of a completed deal (buying or selling a business) in the last three years; open one to read it.`
        : "It filed no notice of a completed purchase or sale of a business in the last three years."
    }`,
    years: acquisitions,
    deals,
  });

  return { symbol: fa.symbol, name: company, quarter, quarterEnd, scenes };
}

/** One filing from SEC's submissions list. */
export interface SecFilingList {
  form: string[];
  filingDate: string[];
  items: string[];
  accessionNumber: string[];
  primaryDocument: string[];
}

/**
 * Completed purchases or sales of a business in the last three years:
 * 8-K filings with item 2.01 ("Completion of Acquisition or Disposition of Assets").
 */
export function completedDeals(cik: number, recent: SecFilingList, today: string): Deal[] {
  const out: Deal[] = [];
  for (let i = 0; i < recent.form.length; i++) {
    if (!recent.form[i].startsWith("8-K")) continue;
    if (!(recent.items[i] ?? "").split(",").includes("2.01")) continue;
    if (days(recent.filingDate[i], today) > 3 * 365) continue;
    const folder = recent.accessionNumber[i].replace(/-/g, "");
    out.push({
      date: recent.filingDate[i],
      url: `https://www.sec.gov/Archives/edgar/data/${cik}/${folder}/${recent.primaryDocument[i]}`,
    });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
}
