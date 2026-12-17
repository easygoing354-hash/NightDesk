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
  /** Fiscal years, oldest first, e.g. { label: "FY2026", end: "2026-09-26" }. */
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
  { label: "Capital spending", tags: ["PaymentsToAcquirePropertyPlantAndEquipment"], negate: true },
  {
    label: "Investing cash flow",
    tags: ["NetCashProvidedByUsedInInvestingActivities", "NetCashProvidedByUsedInInvestingActivitiesContinuingOperations"],
  },
  {
    label: "Financing cash flow",
    tags: ["NetCashProvidedByUsedInFinancingActivities", "NetCashProvidedByUsedInFinancingActivitiesContinuingOperations"],
  },
  { label: "Dividends paid", tags: ["PaymentsOfDividends", "PaymentsOfDividendsCommonStock"], negate: true },
  { label: "Share buybacks", tags: ["PaymentsForRepurchaseOfCommonStock"], negate: true },
];

function days(start: string, end: string): number {
  return (Date.parse(end) - Date.parse(start)) / 86_400_000;
}

/** Full-year numbers from annual reports, keyed by period end date. */
function annualValues(
  facts: SecCompanyFacts,
  tag: string,
  unit: string,
): Map<string, number> {
  const list = facts.facts["us-gaap"]?.[tag]?.units[unit] ?? [];
  const best = new Map<string, SecFact>();
  for (const f of list) {
    if (!ANNUAL_FORMS.has(f.form)) continue;
    // Flows (revenue, cash flow) must cover about a year; balances have no start.
    if (f.start && (days(f.start, f.end) < 340 || days(f.start, f.end) > 380)) continue;
    const seen = best.get(f.end);
    // Prefer the most recently filed number (it includes corrections).
    if (!seen || f.filed > seen.filed) best.set(f.end, f);
  }
  return new Map([...best].map(([end, f]) => [end, f.val]));
}

/**
 * Per-share numbers and share counts, adjusted for stock splits.
 *
 * Each annual report restates its own years after a split, but older years
 * are only found in older reports. So, going from the newest report back,
 * each older report is scaled by how much a year it shares with a newer
 * report changed (e.g. EPS 3.85 before a 10-for-1 split becomes 0.385).
 */
function splitAdjustedValues(
  facts: SecCompanyFacts,
  tag: string,
  unit: string,
): Map<string, number> {
  const list = (facts.facts["us-gaap"]?.[tag]?.units[unit] ?? []).filter(
    (f) =>
      ANNUAL_FORMS.has(f.form) &&
      (!f.start || (days(f.start, f.end) >= 340 && days(f.start, f.end) <= 380)),
  );
  const byFiling = new Map<string, Map<string, number>>();
  for (const f of list) {
    if (!byFiling.has(f.filed)) byFiling.set(f.filed, new Map());
    byFiling.get(f.filed)!.set(f.end, f.val);
  }

  const adjusted = new Map<string, number>();
  for (const filed of [...byFiling.keys()].sort().reverse()) {
    const values = byFiling.get(filed)!;
    let factor = 1;
    for (const [end, val] of values) {
      const newer = adjusted.get(end);
      if (newer !== undefined && val !== 0) {
        factor = newer / val;
        break;
      }
    }
    factor = snapToSplit(factor);
    for (const [end, val] of values) {
      if (!adjusted.has(end)) adjusted.set(end, val * factor);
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

/**
 * Matches a period end date to one of the fiscal year ends, allowing a few
 * days' difference (some companies end the year on "the last Saturday").
 */
function matchYear(ends: string[], end: string): string | null {
  for (const e of ends) {
    if (Math.abs(days(e, end)) <= 7) return e;
  }
  return null;
}

function buildRow(facts: SecCompanyFacts, ends: string[], spec: RowSpec): FinancialRow {
  const unit = spec.unit ?? "USD";
  const byTag = spec.tags.map((tag) => {
    const values = new Map<string, number>();
    const raw =
      spec.format === "perShare" || spec.format === "shares"
        ? splitAdjustedValues(facts, tag, unit)
        : annualValues(facts, tag, unit);
    for (const [end, val] of raw) {
      const year = matchYear(ends, end);
      if (year && !values.has(year)) values.set(year, val);
    }
    return values;
  });
  return {
    label: spec.label,
    format: spec.format ?? "money",
    total: spec.total,
    // For each year, the first tag that has a number wins: companies
    // sometimes switch tags between years.
    values: ends.map((end) => {
      for (const values of byTag) {
        const v = values.get(end);
        if (v !== undefined) return spec.negate ? -v : v;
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

/** The last `count` fiscal years of statements, or null when SEC has none. */
export function buildFinancials(
  symbol: string,
  facts: SecCompanyFacts,
  count = 5,
): FinancialsData | null {
  // Fiscal year ends come from the full-year figures that nearly every company reports.
  const anchors = ["NetIncomeLoss", "ProfitLoss", ...REVENUE, "NetCashProvidedByUsedInOperatingActivities"];
  let ends: string[] = [];
  for (const tag of anchors) {
    const found = [...annualValues(facts, tag, "USD").keys()].sort();
    if (found.length > ends.length) ends = found;
  }
  // Drop near-duplicates (a 52/53-week year reported with two slightly different end dates).
  ends = ends.filter((e, i) => i === 0 || days(ends[i - 1], e) > 300).slice(-count);
  if (ends.length === 0) return null;

  const income = INCOME.map((spec) => buildRow(facts, ends, spec));
  const balance = BALANCE.map((spec) => buildRow(facts, ends, spec));
  const cash = CASH_FLOW.map((spec) => buildRow(facts, ends, spec));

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
    { label: "Revenue growth", format: "percent", values: revenue.map((r, i) => {
      const prev = i > 0 ? revenue[i - 1] : null;
      return r === null || prev === null || prev === 0 ? null : ((r - prev) / Math.abs(prev)) * 100;
    }) },
  ];

  const hasData = (rows: FinancialRow[]) => rows.filter((r) => r.values.some((v) => v !== null));
  const sections: FinancialSection[] = [
    { title: "Income statement", rows: hasData(income) },
    { title: "Margins", rows: hasData(margins) },
    { title: "Balance sheet", rows: hasData(balance) },
    { title: "Cash flow", rows: hasData(cash) },
  ].filter((s) => s.rows.length > 0);

  return {
    symbol,
    name: facts.entityName,
    years: ends.map((end) => ({ label: fiscalLabel(end), end })),
    sections,
  };
}

/** A year ending in early January belongs to the year before (e.g. retailers). */
function fiscalLabel(end: string): string {
  const year = Number(end.slice(0, 4));
  const monthDay = end.slice(5);
  return `FY${monthDay < "01-15" ? year - 1 : year}`;
}
