// Turns SEC "company facts" (numbers companies report in their filings)
// into the FA screen: income statement, balance sheet and cash flow by year.
// Pure functions (no network), so they can be tested.

/** One reported number, as SEC's companyfacts API gives it. */
export interface SecFact {
  start?: string;
  end: string;
  val: number;
  fy?: number;
  fp?: string;
  form: string;
  filed: string;
  frame?: string;
}

export interface SecCompanyFacts {
  cik: number;
  entityName: string;
  facts: {
    "us-gaap"?: Record<string, { units: Record<string, SecFact[]> }>;
  };
}

export type RowFormat = "money" | "perShare" | "shares" | "percent";

export interface FinancialRow {
  label: string;
  format: RowFormat;
  /** One value per year, same order as `years`; null when not reported. */
  values: (number | null)[];
  /** Totals are shown in bold. */
  total?: boolean;
}

export interface FinancialSection {
  title: string;
  rows: FinancialRow[];
}

export interface FinancialsData {
  symbol: string;
  name: string;
  period: Period;
  /** Fiscal years or quarters, oldest first, e.g. { label: "FY2026", end: "2026-09-26" }. */
  years: { label: string; end: string }[];
  sections: FinancialSection[];
}

const ANNUAL_FORMS = new Set(["10-K", "10-K/A", "10-KT"]);

interface RowSpec {
  label: string;
  /** XBRL tags to try, in order, for each year. */
  tags: string[];
  format?: RowFormat;
  unit?: string;
  total?: boolean;
  /** Show the number with the opposite sign (e.g. money spent). */
  negate?: boolean;
}

const REVENUE = [
  "Revenues",
  "RevenueFromContractWithCustomerExcludingAssessedTax",
  "RevenueFromContractWithCustomerIncludingAssessedTax",
  "SalesRevenueNet",
];

const INCOME: RowSpec[] = [
  { label: "Revenue", tags: REVENUE, total: true },
  { label: "Cost of revenue", tags: ["CostOfRevenue", "CostOfGoodsAndServicesSold", "CostOfGoodsSold"] },
  { label: "Gross profit", tags: ["GrossProfit"], total: true },
  { label: "Research & development", tags: ["ResearchAndDevelopmentExpense"] },
  { label: "Selling, general & admin", tags: ["SellingGeneralAndAdministrativeExpense"] },
  { label: "Operating income", tags: ["OperatingIncomeLoss"], total: true },
  {
    label: "Pre-tax income",
    tags: [
      "IncomeLossFromContinuingOperationsBeforeIncomeTaxesExtraordinaryItemsNoncontrollingInterest",
      "IncomeLossFromContinuingOperationsBeforeIncomeTaxesMinorityInterestAndIncomeLossFromEquityMethodInvestments",
    ],
  },
  { label: "Income tax", tags: ["IncomeTaxExpenseBenefit"] },
  { label: "Net income", tags: ["NetIncomeLoss", "ProfitLoss"], total: true },
  { label: "EPS (diluted)", tags: ["EarningsPerShareDiluted", "EarningsPerShareBasicAndDiluted"], format: "perShare", unit: "USD/shares" },
  { label: "Diluted shares", tags: ["WeightedAverageNumberOfDilutedSharesOutstanding"], format: "shares", unit: "shares" },
];

const BALANCE: RowSpec[] = [
  {
    label: "Cash & equivalents",
    tags: ["CashAndCashEquivalentsAtCarryingValue", "CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents"],
  },
  { label: "Current assets", tags: ["AssetsCurrent"] },
  { label: "Goodwill", tags: ["Goodwill"] },
  { label: "Total assets", tags: ["Assets"], total: true },
  { label: "Current liabilities", tags: ["LiabilitiesCurrent"] },
  { label: "Long-term debt", tags: ["LongTermDebtNoncurrent", "LongTermDebt"] },
  { label: "Total liabilities", tags: ["Liabilities"], total: true },
  {
    label: "Shareholders' equity",
    tags: ["StockholdersEquity", "StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest"],
    total: true,
  },
];

const CASH_FLOW: RowSpec[] = [
  {
    label: "Operating cash flow",
    tags: ["NetCashProvidedByUsedInOperatingActivities", "NetCashProvidedByUsedInOperatingActivitiesContinuingOperations"],
    total: true,
  },
  {
    label: "Capital spending",
    tags: ["PaymentsToAcquirePropertyPlantAndEquipment", "PaymentsToAcquireProductiveAssets"],
    negate: true,
  },
  {
    label: "Investing cash flow",
    tags: ["NetCashProvidedByUsedInInvestingActivities", "NetCashProvidedByUsedInInvestingActivitiesContinuingOperations"],
  },
  {
    label: "Financing cash flow",
    tags: ["NetCashProvidedByUsedInFinancingActivities", "NetCashProvidedByUsedInFinancingActivitiesContinuingOperations"],
  },
  {
    label: "Acquisitions",
    tags: ["PaymentsToAcquireBusinessesNetOfCashAcquired", "PaymentsToAcquireBusinessesGross"],
    negate: true,
  },
  { label: "Dividends paid", tags: ["PaymentsOfDividends", "PaymentsOfDividendsCommonStock"], negate: true },
  { label: "Share buybacks", tags: ["PaymentsForRepurchaseOfCommonStock"], negate: true },
];

function days(start: string, end: string): number {
  return (Date.parse(end) - Date.parse(start)) / 86_400_000;
}

/** Annual or quarterly statements. */
export type Period = "annual" | "quarterly";

const QUARTERLY_FORMS = new Set([...ANNUAL_FORMS, "10-Q", "10-Q/A"]);

const isYearLong = (f: SecFact) =>
  !f.start || (days(f.start, f.end) >= 340 && days(f.start, f.end) <= 380);

const isQuarterLong = (start: string, end: string) =>
  days(start, end) >= 75 && days(start, end) <= 105;

/** A reported period: "2024-01-01|2024-03-31", or "|2024-03-31" for a balance on a date. */
const keyOf = (f: { start?: string; end: string }) => `${f.start ?? ""}|${f.end}`;

/** The facts for one tag that suit the chosen period. */
function factsFor(facts: SecCompanyFacts, tag: string, unit: string, period: Period): SecFact[] {
  const list = facts.facts["us-gaap"]?.[tag]?.units[unit] ?? [];
  return period === "annual"
    ? list.filter((f) => ANNUAL_FORMS.has(f.form) && isYearLong(f))
    : list.filter((f) => QUARTERLY_FORMS.has(f.form) && (!f.start || days(f.start, f.end) <= 380));
}

/** Each reported period's number; the most recently filed wins (it includes corrections). */
function latestValues(list: SecFact[]): Map<string, number> {
  const best = new Map<string, SecFact>();
  for (const f of list) {
    const seen = best.get(keyOf(f));
    if (!seen || f.filed > seen.filed) best.set(keyOf(f), f);
  }
  return new Map([...best].map(([key, f]) => [key, f.val]));
}

/**
 * Per-share numbers and share counts, adjusted for stock splits.
 *
 * Each report restates the periods it repeats after a split, but older
 * periods are only found in older reports. So, going from the newest report
 * back, each older report is scaled by how much a period it shares with a
 * newer report changed (e.g. EPS 3.85 before a 10-for-1 split becomes 0.385).
 * A report that shares nothing with newer ones takes the next newer report's scale.
 */
function splitAdjustedValues(list: SecFact[]): Map<string, number> {
  const byFiling = new Map<string, Map<string, number>>();
  for (const f of list) {
    if (!byFiling.has(f.filed)) byFiling.set(f.filed, new Map());
    byFiling.get(f.filed)!.set(keyOf(f), f.val);
  }

  const adjusted = new Map<string, number>();
  let factor = 1;
  for (const filed of [...byFiling.keys()].sort().reverse()) {
    const values = byFiling.get(filed)!;
    for (const [key, val] of values) {
      const newer = adjusted.get(key);
      if (newer !== undefined && val !== 0) {
        factor = snapToSplit(newer / val);
        break;
      }
    }
    for (const [key, val] of values) {
      if (!adjusted.has(key)) adjusted.set(key, val * factor);
    }
  }
  return adjusted;
}

const SPLIT_RATIOS = [1.5, 2, 3, 4, 5, 6, 7, 8, 10, 12, 15, 20, 25, 30, 40, 50, 100];

/**
 * Reports round EPS (0.17 instead of 0.174), so a measured factor is snapped
 * to the nearest usual split ratio. Small differences are corrections, not splits.
 */
function snapToSplit(factor: number): number {
  if (!Number.isFinite(factor) || factor <= 0) return 1;
  const ratio = factor >= 1 ? factor : 1 / factor;
  if (ratio < 1.3) return 1;
  const nearest = SPLIT_RATIOS.reduce((best, r) =>
    Math.abs(r / ratio - 1) < Math.abs(best / ratio - 1) ? r : best,
  );
  if (Math.abs(nearest / ratio - 1) > 0.15) return factor;
  return factor >= 1 ? nearest : 1 / nearest;
}

/** Same date, allowing a few days' difference ("the last Saturday of September"). */
const near = (a: string, b: string) => Math.abs(days(a, b)) <= 7;

interface Reported {
  start: string;
  end: string;
  val: number;
}

function parseKeys(values: Map<string, number>): Reported[] {
  return [...values].map(([key, val]) => {
    const [start, end] = key.split("|");
    return { start, end, val };
  });
}

/**
 * One quarter's number ending on `end`. Companies report most quarters
 * directly, but some figures only as "year to date" (cash flow) or for the
 * full year (the fourth quarter). Then the quarter is the longer period
 * minus the same period cut three months shorter: e.g. Q4 = year − nine months.
 * Balances are simply the number on that date. Share counts are averages
 * and can't be subtracted: the shortest period ending there is used.
 */
function quarterValue(reported: Reported[], end: string, additive: boolean): number | null {
  const ending = reported.filter((r) => near(r.end, end));
  const balance = ending.find((r) => r.start === "");
  if (balance) return balance.val;

  const direct = ending.find((r) => isQuarterLong(r.start, r.end));
  if (direct) return direct.val;

  const longer = ending
    .filter((r) => r.start !== "")
    .sort((a, b) => days(a.start, a.end) - days(b.start, b.end));
  if (!additive) return longer[0]?.val ?? null;

  for (const whole of longer) {
    const part = reported.find(
      (r) => r.start !== "" && near(r.start, whole.start) && isQuarterLong(r.end, whole.end),
    );
    if (part) return whole.val - part.val;
  }
  return null;
}

/** One row's numbers, one per period end in `ends`. */
function series(
  facts: SecCompanyFacts,
  tag: string,
  unit: string,
  format: RowFormat,
  period: Period,
  ends: string[],
): (number | null)[] {
  const list = factsFor(facts, tag, unit, period);
  const values =
    format === "perShare" || format === "shares" ? splitAdjustedValues(list) : latestValues(list);
  const reported = parseKeys(values);
  if (period === "quarterly") {
    return ends.map((end) => quarterValue(reported, end, format !== "shares"));
  }
  return ends.map((end) => reported.find((r) => near(r.end, end))?.val ?? null);
}

function buildRow(
  facts: SecCompanyFacts,
  ends: string[],
  spec: RowSpec,
  period: Period,
): FinancialRow {
  const format = spec.format ?? "money";
  const byTag = spec.tags.map((tag) =>
    series(facts, tag, spec.unit ?? "USD", format, period, ends),
  );
  return {
    label: spec.label,
    format,
    total: spec.total,
    // For each period, the first tag that has a number wins: companies
    // sometimes switch tags between years.
    values: ends.map((_, i) => {
      for (const values of byTag) {
        const v = values[i];
        if (v !== null) return spec.negate ? -v : v;
      }
      return null;
    }),
  };
}

function ratio(a: (number | null)[], b: (number | null)[]): (number | null)[] {
  return a.map((x, i) => {
    const y = b[i];
    return x === null || y === null || y === 0 ? null : (x / y) * 100;
  });
}

// Fiscal periods come from the figures that nearly every company reports.
const ANCHORS = ["NetIncomeLoss", "ProfitLoss", ...REVENUE, "NetCashProvidedByUsedInOperatingActivities"];

/** Fiscal year end dates, oldest first. */
function yearEnds(facts: SecCompanyFacts): string[] {
  let ends: string[] = [];
  for (const tag of ANCHORS) {
    const found = [...new Set(factsFor(facts, tag, "USD", "annual").map((f) => f.end))].sort();
    if (found.length > ends.length) ends = found;
  }
  // Drop near-duplicates (a 52/53-week year reported with two slightly different end dates).
  return ends.filter((e, i) => i === 0 || days(ends[i - 1], e) > 300);
}

/** Quarter end dates that have a net income or revenue number, oldest first. */
function quarterEnds(facts: SecCompanyFacts): string[] {
  const candidates = new Set<string>();
  for (const tag of ANCHORS) {
    for (const f of factsFor(facts, tag, "USD", "quarterly")) if (f.start) candidates.add(f.end);
  }
  const sorted = [...candidates].sort().filter((e, i, all) => i === 0 || days(all[i - 1], e) > 20);
  const anchors = ANCHORS.slice(0, -1).map((tag) =>
    series(facts, tag, "USD", "money", "quarterly", sorted),
  );
  return sorted.filter((_, i) => anchors.some((values) => values[i] !== null));
}

/** "Q3 FY2026": the fiscal year is the first year end on or after the quarter. */
function quarterLabel(end: string, yearEndDates: string[]): string {
  let fiscalEnd = yearEndDates.find((y) => days(end, y) >= -7);
  if (!fiscalEnd) {
    // The current fiscal year hasn't ended yet: count on from the last one.
    const last = yearEndDates.at(-1);
    if (!last) return end;
    const date = new Date(last);
    while (days(end, date.toISOString().slice(0, 10)) < -7) {
      date.setUTCFullYear(date.getUTCFullYear() + 1);
    }
    fiscalEnd = date.toISOString().slice(0, 10);
  }
  const quarter = Math.min(4, Math.max(1, 4 - Math.round(days(end, fiscalEnd) / 91.3)));
  return `Q${quarter} ${fiscalLabel(fiscalEnd)}`;
}

/** Statements for the last `count` fiscal years (or quarters), or null when SEC has none. */
export function buildFinancials(
  symbol: string,
  facts: SecCompanyFacts,
  period: Period = "annual",
  count = period === "annual" ? 5 : 8,
): FinancialsData | null {
  const years = yearEnds(facts);
  // Growth compares with the year before, or the same quarter a year before,
  // so a few extra earlier periods are built and then cut off.
  const lag = period === "annual" ? 1 : 4;
  const ends = (period === "annual" ? years : quarterEnds(facts)).slice(-(count + lag));
  if (ends.length === 0) return null;

  const build = (specs: RowSpec[]) => specs.map((spec) => buildRow(facts, ends, spec, period));
  const income = build(INCOME);
  const balance = build(BALANCE);
  const cash = build(CASH_FLOW);

  const get = (rows: FinancialRow[], label: string) => rows.find((r) => r.label === label)!.values;
  const revenue = get(income, "Revenue");
  const cost = get(income, "Cost of revenue");
  const gross = get(income, "Gross profit");
  // Fill in gross profit when only revenue and cost are reported.
  gross.forEach((g, i) => {
    if (g === null && revenue[i] !== null && cost[i] !== null) gross[i] = revenue[i]! - cost[i]!;
  });

  const operating = get(cash, "Operating cash flow");
  const capex = get(cash, "Capital spending");
  const freeCashFlow = operating.map((o, i) => (o === null ? null : o + (capex[i] ?? 0)));
  cash.splice(2, 0, { label: "Free cash flow", format: "money", total: true, values: freeCashFlow });

  const margins: FinancialRow[] = [
    { label: "Gross margin", format: "percent", values: ratio(gross, revenue) },
    { label: "Operating margin", format: "percent", values: ratio(get(income, "Operating income"), revenue) },
    { label: "Net margin", format: "percent", values: ratio(get(income, "Net income"), revenue) },
    {
      label: period === "annual" ? "Revenue growth" : "Revenue growth (vs year before)",
      format: "percent",
      values: revenue.map((r, i) => {
        const prev = i >= lag ? revenue[i - lag] : null;
        return r === null || prev === null || prev === 0 ? null : ((r - prev) / Math.abs(prev)) * 100;
      }),
    },
  ];

  const shown = Math.min(count, ends.length);
  const trim = (rows: FinancialRow[]) =>
    rows
      .map((r) => ({ ...r, values: r.values.slice(-shown) }))
      .filter((r) => r.values.some((v) => v !== null));
  const sections: FinancialSection[] = [
    { title: "Income statement", rows: trim(income) },
    { title: "Margins", rows: trim(margins) },
    { title: "Balance sheet", rows: trim(balance) },
    { title: "Cash flow", rows: trim(cash) },
  ].filter((s) => s.rows.length > 0);

  return {
    symbol,
    name: facts.entityName,
    period,
    years: ends.slice(-shown).map((end) => ({
      label: period === "annual" ? fiscalLabel(end) : quarterLabel(end, years),
      end,
    })),
    sections,
  };
}

/** A year ending in early January belongs to the year before (e.g. retailers). */
function fiscalLabel(end: string): string {
  const year = Number(end.slice(0, 4));
  const monthDay = end.slice(5);
  return `FY${monthDay < "01-15" ? year - 1 : year}`;
}

/** One fiscal year's total; `partial` when the year isn't over yet ("so far"). */
export interface YearTotal {
  label: string;
  value: number;
  partial: boolean;
}

const ACQUISITION_TAGS = ["PaymentsToAcquireBusinessesNetOfCashAcquired", "PaymentsToAcquireBusinessesGross"];

/**
 * Cash paid to buy other businesses, per fiscal year, for the last `count`
 * years (the current one so far). Companies often report this only "year to
 * date", so each year uses its longest reported stretch instead of quarters.
 */
export function acquisitionsByYear(facts: SecCompanyFacts, count = 3): YearTotal[] {
  const ends = yearEnds(facts);
  if (ends.length === 0) return [];
  const shift = (d: string, years: number, extraDays = 0) => {
    const date = new Date(Date.parse(d) + extraDays * 86_400_000);
    date.setUTCFullYear(date.getUTCFullYear() + years);
    return date.toISOString().slice(0, 10);
  };
  // Each fiscal year runs from the day after the previous year end; the
  // current one ends about a year after the last reported year end.
  const years = [...ends, shift(ends.at(-1)!, 1)].slice(1).map((end, i) => ({
    start: shift(ends[i], 0, 1),
    end,
    finished: i < ends.length - 1,
  }));

  // For each year, the longest stretch reported, from the first tag that has one.
  const best = new Map<string, { reachedEnd: string; value: number }>();
  for (const tag of ACQUISITION_TAGS) {
    const found = new Map<string, { reachedEnd: string; value: number }>();
    for (const [key, value] of latestValues(factsFor(facts, tag, "USD", "quarterly"))) {
      const [start, end] = key.split("|");
      const year = start ? years.find((y) => near(y.start, start)) : undefined;
      if (!year || days(start, end) < 75) continue;
      const seen = found.get(year.start);
      if (!seen || end > seen.reachedEnd) found.set(year.start, { reachedEnd: end, value });
    }
    for (const [start, total] of found) if (!best.has(start)) best.set(start, total);
  }

  // Only recent years: a number from 2010 says nothing about today.
  return years
    .slice(-count)
    .filter((y) => best.has(y.start))
    .map((y) => {
      const total = best.get(y.start)!;
      const whole = near(total.reachedEnd, y.end);
      const months = Math.round(days(y.start, total.reachedEnd) / 91.3) * 3;
      return {
        label: whole
          ? fiscalLabel(y.end)
          : y.finished
            ? `${fiscalLabel(y.end)} (first ${months} months)`
            : `${fiscalLabel(y.end)} so far`,
        value: total.value,
        partial: !whole,
      };
    });
}

/** Revenue and net income over the last twelve months, for the projection's first year. */
export interface TrailingTwelveMonths {
  revenue: number | null;
  netIncome: number | null;
  /** The last quarter included, e.g. "Q3 FY2026"; or "FY2025" when only a full year was available. */
  through: string;
}

/**
 * The sum of the last four reported quarters. When those aren't all
 * available, the latest full fiscal year is used instead.
 */
export function trailingTwelveMonths(facts: SecCompanyFacts): TrailingTwelveMonths | null {
  const pick = (data: FinancialsData | null, label: string) =>
    data?.sections[0].rows.find((r) => r.label === label)?.values ?? [];
  const sum = (values: (number | null)[]) =>
    values.length === 4 && values.every((v) => v !== null)
      ? values.reduce((a, b) => a! + b!, 0)
      : null;

  const quarters = buildFinancials("", facts, "quarterly", 4);
  if (quarters && quarters.years.length === 4) {
    const revenue = sum(pick(quarters, "Revenue"));
    const netIncome = sum(pick(quarters, "Net income"));
    if (revenue !== null && netIncome !== null) {
      return { revenue, netIncome, through: quarters.years[3].label };
    }
  }

  const year = buildFinancials("", facts, "annual", 1);
  if (!year) return null;
  const revenue = pick(year, "Revenue")[0] ?? null;
  const netIncome = pick(year, "Net income")[0] ?? null;
  if (revenue === null && netIncome === null) return null;
  return { revenue, netIncome, through: year.years[0].label };
}
