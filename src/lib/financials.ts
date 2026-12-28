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
    /** The filings' cover pages, e.g. shares outstanding. */
    dei?: Record<string, { units: Record<string, SecFact[]> }>;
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

const BASIC_SHARES = "WeightedAverageNumberOfSharesOutstandingBasic";
const DILUTED_SHARES = "WeightedAverageNumberOfDilutedSharesOutstanding";

const REVENUE = [
  "Revenues",
  "RevenueFromContractWithCustomerExcludingAssessedTax",
  "RevenueFromContractWithCustomerIncludingAssessedTax",
  "SalesRevenueNet",
];

// Software companies such as Adobe file R&D under its own name.
const RND = ["ResearchAndDevelopmentExpense", "ResearchAndDevelopmentExpenseExcludingAcquiredInProcessCost", "ResearchAndDevelopmentExpenseSoftwareExcludingAcquiredInProcessCost"];

// Meta, IREN, Cipher and Hut 8 count finance leases in.
const PPE_WITH_LEASES =
  "PropertyPlantAndEquipmentAndFinanceLeaseRightOfUseAssetAfterAccumulatedDepreciationAndAmortization";
const DEBT_CURRENT = ["LongTermDebtCurrent", "DebtCurrent", "NotesPayableCurrent"];
// Oracle, Applied Digital and Galaxy call it notes.
const DEBT_LONG = ["LongTermDebtNoncurrent", "LongTermNotesAndLoans", "LongTermNotesPayable"];
/** All borrowing, short and long together, for companies that file no long-term part (CoreWeave, Hut 8). */
const DEBT_TOTAL = ["LongTermDebt", "DebtLongtermAndShorttermCombinedAmount", "DebtInstrumentCarryingAmount"];

const INCOME: RowSpec[] = [
  { label: "Revenue", tags: REVENUE, total: true },
  { label: "Cost of revenue", tags: ["CostOfRevenue", "CostOfGoodsAndServicesSold", "CostOfGoodsSold"] },
  { label: "Gross profit", tags: ["GrossProfit"], total: true },
  { label: "Research & development", tags: RND },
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

/**
 * Profit left for common shareholders, after preferred shareholders' cut (Celsius,
 * Oracle). Companies without preferred stock usually don't file it: then it's net income.
 */
const COMMON_NET_INCOME: RowSpec = {
  label: "Net income to common",
  tags: ["NetIncomeLossAvailableToCommonStockholdersBasic", "NetIncomeLoss", "ProfitLoss"],
};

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
    tags: [
      "PaymentsToAcquirePropertyPlantAndEquipment",
      "PaymentsToAcquireProductiveAssets",
      "PaymentsToAcquireMachineryAndEquipment",
    ],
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
  const all = facts.facts["us-gaap"]?.[tag]?.units[unit] ?? [];
  // A stray value without a start date among amounts over a period isn't a balance (IREN's capital spending).
  const overTime = all.filter((f) => f.start);
  const list = overTime.length > all.length / 2 ? overTime : all;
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
 * Share counts in single shares. Some companies file them in thousands or
 * millions by mistake (McDonald's: 708.3); the shares outstanding on the same
 * filing's cover page show which.
 */
function wholeShares(facts: SecCompanyFacts, list: SecFact[]): SecFact[] {
  const covers = facts.facts.dei?.EntityCommonStockSharesOutstanding?.units.shares ?? [];
  const coverOf = new Map(covers.map((f) => [f.filed, f.val]));
  return list.map((f) => {
    const times = (coverOf.get(f.filed) ?? 0) / f.val;
    const scale = [1e3, 1e6].find((s) => times > s / 5 && times < s * 5);
    return scale ? { ...f, val: Math.round(f.val * scale) } : f;
  });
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
function quarterValue(reported: Reported[], end: string, additive: boolean, basic?: Reported[]): number | null {
  const ending = reported.filter((r) => near(r.end, end));
  const balance = ending.find((r) => r.start === "");
  if (balance) return balance.val;

  // A quarter with exactly the full year's amount is the year filed under the wrong dates (Oracle FY2021 and FY2022).
  const direct = ending.find(
    (r) =>
      isQuarterLong(r.start, r.end) &&
      !(additive && r.val !== 0 && ending.some((y) => y.start !== "" && days(y.start, y.end) > 340 && y.val === r.val)),
  );
  if (direct) return direct.val;

  const longer = ending
    .filter((r) => r.start !== "" && !(additive && isQuarterLong(r.start, r.end)))
    .sort((a, b) => days(a.start, a.end) - days(b.start, b.end));
  if (!additive) return averageOfQuarter(reported, longer[0], basic);

  for (const whole of longer) {
    const part = reported.find(
      (r) => r.start !== "" && near(r.start, whole.start) && isQuarterLong(r.end, whole.end),
    );
    if (part) return whole.val - part.val;
  }
  return null;
}

/**
 * The last quarter's average share count from the full year's. When that can't
 * be worked out, the quarter before's count.
 */
function averageOfQuarter(reported: Reported[], whole: Reported | undefined, basic?: Reported[]): number | null {
  if (!whole) return null;
  const worked = workedOutAverage(reported, whole, basic);
  if (worked !== null) return worked;
  const before = reported.find((r) => isQuarterLong(r.start, r.end) && isQuarterLong(r.end, whole.end));
  return (before ?? whole).val;
}

/**
 * Four times the year's average less three times the nine months'. Null when it
 * isn't believable: a diluted count can leave out in the year what it included in
 * the nine months (Broadcom FY2022), so it's held against the basic count, which
 * is also what shows a real jump in shares (Rivian's IPO).
 */
function workedOutAverage(reported: Reported[], whole: Reported, basic?: Reported[]): number | null {
  if (days(whole.start, whole.end) <= 340) return null;
  const before = reported.find((r) => isQuarterLong(r.start, r.end) && isQuarterLong(r.end, whole.end));
  const part = reported.find((r) => near(r.start, whole.start) && isQuarterLong(r.end, whole.end));
  if (!before || !part) return null;
  const quarter = 4 * whole.val - 3 * part.val;
  const basicWhole = basic?.find((r) => near(r.start, whole.start) && near(r.end, whole.end));
  const basicQuarter = basic && basicWhole ? workedOutAverage(basic, basicWhole) : null;
  if (basicQuarter !== null && quarter < basicQuarter * 0.995) return null;
  if (basicQuarter !== null && quarter < basicQuarter * 1.25) return quarter;
  const change = quarter / before.val;
  // A basic count is a plain average, so it may jump; a diluted one alone may not.
  return change > 0.8 && change < (basic ? 1.25 : 10) ? quarter : null;
}

/** Every number one tag has for the chosen period. */
function reportedFor(
  facts: SecCompanyFacts,
  tag: string,
  unit: string,
  format: RowFormat,
  period: Period,
): Reported[] {
  const list = factsFor(facts, tag, unit, period);
  if (format === "shares") return parseKeys(splitAdjustedValues(wholeShares(facts, list)));
  return parseKeys(format === "perShare" ? splitAdjustedValues(list) : latestValues(list));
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
  const reported = reportedFor(facts, tag, unit, format, period);
  if (period === "quarterly") {
    const basic = tag === DILUTED_SHARES ? reportedFor(facts, BASIC_SHARES, unit, format, period) : undefined;
    return ends.map((end) => quarterValue(reported, end, format !== "shares", basic));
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
  const unit = spec.unit ?? "USD";
  const byTag = spec.tags.map((tag) => series(facts, tag, unit, format, period, ends));
  // Sales can't be below zero: the year was restated, the nine months weren't (Applied Digital FY2025).
  if (period === "quarterly" && spec.tags === REVENUE) {
    byTag.forEach((values) => values.forEach((v, i) => v !== null && v < 0 && (values[i] = null)));
  }
  // Revenue for a quarter no single tag has: the full year can be under one tag and
  // the nine months under another (Applied Digital, Keel), so subtract across tags.
  // Only for revenue, whose tags all name the same line.
  if (period === "quarterly" && spec.tags === REVENUE) {
    const all = new Map<string, Reported>();
    for (const tag of spec.tags) {
      for (const r of reportedFor(facts, tag, unit, format, period)) {
        if (!all.has(keyOf(r))) all.set(keyOf(r), r);
      }
    }
    byTag.push(ends.map((end) => quarterValue([...all.values()], end, true)));
  }
  // For each period, the first tag that has a number wins: companies
  // sometimes switch tags between years.
  const values = ends.map((_, i) => {
    for (const tagValues of byTag) {
      const v = tagValues[i];
      if (v !== null) return spec.negate ? -v : v;
    }
    return null;
  });
  return {
    label: spec.label,
    format,
    total: spec.total,
    values: format === "perShare" && period === "quarterly" ? checkedEps(facts, ends, spec, values) : values,
  };
}

/**
 * A quarter's EPS that was never filed on its own (the fourth) is the year's less
 * the nine months', which is wrong when the share count moved in between (IREN,
 * WhiteFiber). When it's clearly off, net income ÷ that quarter's shares instead,
 * but only with a share count worked out from the filings, never a guessed one.
 */
function checkedEps(facts: SecCompanyFacts, ends: string[], spec: RowSpec, values: (number | null)[]): (number | null)[] {
  const filed = spec.tags.flatMap((tag) => reportedFor(facts, tag, spec.unit ?? "USD", "perShare", "quarterly"));
  const basic = spec.tags[0] === "EarningsPerShareBasic";
  // Common shareholders never get more than the whole net income: a bigger number is a mismatched filing.
  const whole = buildRow(facts, ends, { label: "", tags: ["NetIncomeLoss", "ProfitLoss"] }, "quarterly").values;
  const income = buildRow(facts, ends, COMMON_NET_INCOME, "quarterly").values.map((v, i) =>
    v === null || whole[i] === null ? v : Math.min(v, whole[i]!),
  );
  const counts = (tag: string) => reportedFor(facts, tag, "shares", "shares", "quarterly");
  const basicCounts = counts(BASIC_SHARES);
  const shares = basic ? basicCounts : counts(DILUTED_SHARES);
  return values.map((v, i) => {
    if (v === null || filed.some((r) => near(r.end, ends[i]) && isQuarterLong(r.start, r.end))) return v;
    const net = income[i];
    const year = shares.find((r) => near(r.end, ends[i]) && days(r.start, r.end) > 340);
    const count = year && workedOutAverage(shares, year, basic ? undefined : basicCounts);
    if (net === null || !count) return v;
    const agrees = (income: number) => Math.abs(income / count - v) <= Math.max(0.025, Math.abs(v) * 0.03);
    // Ondas filed nine months' loss to common shareholders as a profit: the whole net income shows v was right.
    return agrees(net) || (whole[i] !== null && agrees(whole[i]!)) ? v : net / count;
  });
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
  /** What's left for common shareholders, so dividing it by common shares gives EPS. */
  netIncome: number | null;
  /** The last quarter included, e.g. "Q3 FY2026"; or "FY2025" when only a full year was available. */
  through: string;
  /** The date the twelve months end, e.g. "2026-09-26". */
  end: string;
  /** Each quarter's revenue, diluted EPS and net income to common, oldest first; empty when only a full year was available. */
  quarters: { end: string; revenue: number | null; eps: number | null; netIncome: number | null }[];
  /** Diluted shares (average over the newest period; after a 10-K that's the full year). */
  dilutedShares: number | null;
}

/**
 * The sum of the last four reported quarters. When those aren't all
 * available, the latest full fiscal year is used instead.
 */
export function trailingTwelveMonths(facts: SecCompanyFacts): TrailingTwelveMonths | null {
  const pick = (data: FinancialsData | null, label: string) =>
    data?.sections[0].rows.find((r) => r.label === label)?.values ?? [];
  const commonNetIncome = (data: FinancialsData, period: Period) =>
    buildRow(facts, data.years.map((y) => y.end), COMMON_NET_INCOME, period).values;
  const sum = (values: (number | null)[]) =>
    values.length === 4 && values.every((v) => v !== null)
      ? values.reduce((a, b) => a! + b!, 0)
      : null;

  const quarters = buildFinancials("", facts, "quarterly", 4);
  if (quarters && quarters.years.length === 4) {
    const revenues = pick(quarters, "Revenue");
    const revenue = sum(revenues);
    const incomes = commonNetIncome(quarters, "quarterly");
    const netIncome = sum(incomes);
    const eps = pick(quarters, "EPS (diluted)");
    if (revenue !== null && netIncome !== null) {
      return {
        revenue,
        netIncome,
        through: quarters.years[3].label,
        end: quarters.years[3].end,
        quarters: quarters.years.map((y, i) => ({ end: y.end, revenue: revenues[i], eps: eps[i] ?? null, netIncome: incomes[i] })),
        dilutedShares: pick(quarters, "Diluted shares").findLast((v) => v !== null) ?? null,
      };
    }
  }

  const year = buildFinancials("", facts, "annual", 1);
  if (!year) return null;
  const revenue = pick(year, "Revenue")[0] ?? null;
  const netIncome = commonNetIncome(year, "annual")[0] ?? null;
  if (revenue === null && netIncome === null) return null;
  return {
    revenue,
    netIncome,
    through: year.years[0].label,
    end: year.years[0].end,
    quarters: [],
    dilutedShares: pick(year, "Diluted shares")[0] ?? null,
  };
}

// ---------- Statements laid out for the FA screen ----------

/** One line of a statement, with its change against a year before. */
export interface StatementRow {
  label: string;
  format: RowFormat;
  values: (number | null)[];
  /** Percent change against the same period a year earlier. */
  changes: (number | null)[];
  total?: boolean;
}

export interface StatementGroup {
  /** "Assets", "Opex"…; null for a group with no heading. */
  title: string | null;
  rows: StatementRow[];
}

export type StatementKey = "income" | "balance" | "cash";

export interface Statement {
  key: StatementKey;
  title: string;
  groups: StatementGroup[];
}

export interface StatementsData {
  symbol: string;
  name: string;
  period: Period;
  years: { label: string; end: string }[];
  statements: Statement[];
}

/** A row read from filings, or worked out from rows above it. */
type LineSpec =
  | (RowSpec & { id: string })
  | {
      id: string;
      label: string;
      total?: boolean;
      /** `whole` minus the `parts` (missing parts count as 0). */
      remainder: { whole: string; parts: string[] };
    };

interface GroupSpec {
  title: string | null;
  lines: LineSpec[];
}

const INCOME_LAYOUT: GroupSpec[] = [
  {
    title: "Metric",
    lines: [
      { id: "revenue", label: "Total revenue", tags: REVENUE, total: true },
      { id: "cost", label: "Cost of revenue", tags: ["CostOfRevenue", "CostOfGoodsAndServicesSold", "CostOfGoodsSold"] },
      { id: "gross", label: "Gross profit", tags: ["GrossProfit"], total: true },
    ],
  },
  {
    title: "Opex",
    lines: [
      { id: "sga", label: "SG&A", tags: ["SellingGeneralAndAdministrativeExpense"] },
      { id: "rnd", label: "R&D", tags: RND },
      { id: "opex", label: "Total opex", tags: ["OperatingExpenses"], total: true },
      { id: "operating", label: "Operating income", tags: ["OperatingIncomeLoss"], total: true },
    ],
  },
  {
    title: null,
    lines: [
      { id: "net", label: "Net income", tags: ["NetIncomeLoss", "ProfitLoss"], total: true },
      {
        id: "epsBasic",
        label: "Basic EPS",
        tags: ["EarningsPerShareBasic", "EarningsPerShareBasicAndDiluted"],
        format: "perShare",
        unit: "USD/shares",
      },
      {
        id: "epsDiluted",
        label: "Diluted EPS",
        tags: ["EarningsPerShareDiluted", "EarningsPerShareBasicAndDiluted"],
        format: "perShare",
        unit: "USD/shares",
      },
    ],
  },
];

const BALANCE_LAYOUT: GroupSpec[] = [
  {
    title: "Assets",
    lines: [
      {
        id: "cash",
        label: "Cash and equiv.",
        tags: ["CashAndCashEquivalentsAtCarryingValue", "CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents"],
      },
      {
        id: "securities",
        label: "Securities",
        tags: ["MarketableSecuritiesCurrent", "ShortTermInvestments", "AvailableForSaleSecuritiesDebtSecuritiesCurrent"],
      },
      { id: "receivables", label: "Acc. receivables", tags: ["AccountsReceivableNetCurrent"] },
      { id: "inventory", label: "Inventory", tags: ["InventoryNet"] },
      {
        id: "otherCurrent",
        label: "Oth. current assets",
        remainder: { whole: "currentAssets", parts: ["cash", "securities", "receivables", "inventory"] },
      },
      { id: "currentAssets", label: "Total current assets", tags: ["AssetsCurrent"], total: true },
      { id: "ppe", label: "Property, equipment", tags: ["PropertyPlantAndEquipmentNet", PPE_WITH_LEASES] },
      { id: "leaseAsset", label: "Op. lease", tags: ["OperatingLeaseRightOfUseAsset"] },
      { id: "goodwill", label: "Goodwill", tags: ["Goodwill"] },
      {
        id: "intangibles",
        label: "Intangibles",
        tags: ["IntangibleAssetsNetExcludingGoodwill", "FiniteLivedIntangibleAssetsNet"],
      },
      {
        id: "otherAssets",
        label: "Other assets",
        remainder: { whole: "assets", parts: ["currentAssets", "ppe", "leaseAsset", "goodwill", "intangibles"] },
      },
      { id: "assets", label: "Total assets", tags: ["Assets"], total: true },
    ],
  },
  {
    title: "Liabilities/Equity",
    lines: [
      { id: "payable", label: "Accounts payable", tags: ["AccountsPayableCurrent"] },
      { id: "debtCurrent", label: "Short-term debt", tags: DEBT_CURRENT },
      { id: "leaseCurrent", label: "Op. lease liab. current", tags: ["OperatingLeaseLiabilityCurrent"] },
      {
        id: "accrued",
        label: "Accrued exp. and other",
        remainder: { whole: "currentLiabilities", parts: ["payable", "debtCurrent", "leaseCurrent"] },
      },
      { id: "currentLiabilities", label: "Total current liab.", tags: ["LiabilitiesCurrent"], total: true },
      { id: "debt", label: "Long-term debt", tags: DEBT_LONG },
      { id: "leaseLong", label: "Op. lease, non-current", tags: ["OperatingLeaseLiabilityNoncurrent"] },
      {
        id: "otherLiabilities",
        label: "Other liabilities",
        remainder: { whole: "liabilities", parts: ["currentLiabilities", "debt", "leaseLong"] },
      },
      { id: "liabilities", label: "Total liabilities", tags: ["Liabilities"], total: true },
    ],
  },
  {
    title: "Other",
    lines: [
      { id: "otherEquity", label: "Other equity", remainder: { whole: "equity", parts: ["retained"] } },
      { id: "retained", label: "Retained earnings", tags: ["RetainedEarningsAccumulatedDeficit"] },
      {
        id: "equity",
        label: "Total equity",
        tags: ["StockholdersEquity", "StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest"],
        total: true,
      },
      { id: "liabilitiesAndEquity", label: "Total liab. + equity", tags: ["LiabilitiesAndStockholdersEquity"], total: true },
    ],
  },
];

const CASH_LAYOUT: GroupSpec[] = [
  {
    title: "Cash flow",
    lines: [
      { id: "operatingCash", ...CASH_FLOW[0], label: "Operating cash flow" },
      { id: "capex", ...CASH_FLOW[1], label: "Capital spending" },
      { id: "fcf", label: "Free cash flow", total: true, remainder: { whole: "operatingCash", parts: ["capexSpent"] } },
      { id: "investing", ...CASH_FLOW[2] },
      { id: "financing", ...CASH_FLOW[3] },
    ],
  },
  {
    title: "Where cash went",
    lines: [
      { id: "acquisitions", ...CASH_FLOW[4] },
      { id: "dividends", ...CASH_FLOW[5] },
      { id: "buybacks", ...CASH_FLOW[6] },
    ],
  },
];

function changeAgainst(values: (number | null)[], lag: number): (number | null)[] {
  return values.map((v, i) => {
    const before = i >= lag ? values[i - lag] : null;
    // From a loss to a profit (or back) has no meaningful percent.
    if (v === null || before === null || before === 0 || Math.sign(v) !== Math.sign(before)) return null;
    const percent = ((v - before) / Math.abs(before)) * 100;
    // Growth from next to nothing (Galaxy's first filing was an empty shell's $1,000) isn't a useful percent.
    return percent > 100_000 ? null : percent;
  });
}

/**
 * Income statement, balance sheet and cash flow, laid out line by line like
 * a company's own statements, for the last `count` years (or quarters).
 */
export function buildStatements(
  symbol: string,
  facts: SecCompanyFacts,
  period: Period = "annual",
  count = period === "annual" ? 5 : 8,
): StatementsData | null {
  const years = yearEnds(facts);
  const lag = period === "annual" ? 1 : 4;
  const ends = (period === "annual" ? years : quarterEnds(facts)).slice(-(count + lag));
  if (ends.length === 0) return null;

  const found = new Map<string, (number | null)[]>();
  const read = (spec: RowSpec) => buildRow(facts, ends, spec, period).values;
  const zero = (id: string, i: number) => found.get(id)?.[i] ?? 0;

  // Read every filed line first, so worked-out lines can use any of them.
  const layouts: [StatementKey, string, GroupSpec[]][] = [
    ["income", "Income statement", INCOME_LAYOUT],
    ["balance", "Balance sheet", BALANCE_LAYOUT],
    ["cash", "Cash flow", CASH_LAYOUT],
  ];
  for (const [, , groups] of layouts) {
    for (const line of groups.flatMap((g) => g.lines)) {
      if ("tags" in line) found.set(line.id, read(line));
    }
  }

  // Fill gaps that follow from other lines.
  const fill = (id: string, compute: (i: number) => number | null) => {
    const values = found.get(id)!;
    values.forEach((v, i) => {
      if (v === null) values[i] = compute(i);
    });
  };
  const has = (id: string, i: number) => found.get(id)?.[i] != null;
  fill("gross", (i) => (has("revenue", i) && has("cost", i) ? zero("revenue", i) - zero("cost", i) : null));
  fill("opex", (i) => (has("gross", i) && has("operating", i) ? zero("gross", i) - zero("operating", i) : null));
  fill("sga", (i) => {
    const parts = [
      read({ label: "", tags: ["SellingAndMarketingExpense"] })[i],
      read({ label: "", tags: ["GeneralAndAdministrativeExpense"] })[i],
    ];
    if (!parts.every((p) => p !== null)) return null;
    const sum = parts[0]! + parts[1]!;
    // A later filing can relabel a year's whole operating cost as "general and
    // administrative" (Celsius did for 2021); adding the old selling cost on top
    // would count it twice, so a sum above the total operating cost isn't used.
    if (has("opex", i) && sum > zero("opex", i) * 1.001) return null;
    return sum;
  });
  // With outside owners' share of subsidiaries when filed: that isn't owed to anyone (Oracle).
  const allEquity = read({ label: "", tags: ["StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest"] });
  fill("liabilities", (i) => {
    if (!has("liabilitiesAndEquity", i) || !has("equity", i)) return null;
    const owed = zero("liabilitiesAndEquity", i) - (allEquity[i] ?? zero("equity", i));
    // Below zero, the two came from different filings (Galaxy's first one was an empty shell's).
    return owed < 0 ? null : owed;
  });
  // Capital spending is shown as negative; free cash flow adds it back.
  found.set("capexSpent", found.get("capex")!.map((v) => (v === null ? null : -v)));

  const shown = Math.min(count, ends.length);
  const statements: Statement[] = layouts.map(([key, title, groups]) => ({
    key,
    title,
    groups: groups
      .map((group) => ({
        title: group.title,
        rows: group.lines
          .map((line): StatementRow => {
            let values: (number | null)[];
            if ("remainder" in line) {
              const { whole, parts } = line.remainder;
              values = ends.map((_, i) => (has(whole, i) ? parts.reduce((left, p) => left - zero(p, i), zero(whole, i)) : null));
              // A sliver left over from rounding isn't a real line.
              const scale = Math.max(...ends.map((_, i) => Math.abs(zero(whole, i))));
              values = values.map((v) => (v !== null && Math.abs(v) < scale * 0.0005 ? 0 : v));
              found.set(line.id, values);
            } else {
              values = found.get(line.id)!;
            }
            const format = "format" in line && line.format ? line.format : "money";
            return {
              label: line.label,
              format,
              total: line.total,
              values: values.slice(-shown),
              changes: changeAgainst(values, lag).slice(-shown),
            };
          })
          .filter((row) => row.values.some((v) => v !== null && v !== 0)),
      }))
      .filter((group) => group.rows.length > 0),
  }));

  return {
    symbol,
    name: facts.entityName,
    period,
    years: ends.slice(-shown).map((end) => ({
      label: period === "annual" ? fiscalLabel(end) : quarterLabel(end, years),
      end,
    })),
    statements: statements.filter((s) => s.groups.length > 0),
  };
}

// ---------- Quarterly series for the CH charts ----------

export type QuarterSeriesKey =
  | "revenue"
  | "grossProfit"
  | "operatingIncome"
  | "netIncome"
  | "eps"
  | "operatingCashFlow"
  | "capex"
  | "rnd"
  | "tax"
  | "dividends"
  | "buybacks"
  | "shares"
  | "currentAssets"
  | "currentLiabilities"
  | "cash"
  | "securities"
  | "debtCurrent"
  | "debtLong"
  | "equity"
  | "assets";

const QUARTER_SPECS: Record<QuarterSeriesKey, RowSpec> = {
  revenue: { label: "", tags: REVENUE },
  grossProfit: { label: "", tags: ["GrossProfit"] },
  operatingIncome: { label: "", tags: ["OperatingIncomeLoss"] },
  netIncome: { label: "", tags: ["NetIncomeLoss", "ProfitLoss"] },
  eps: {
    label: "",
    tags: ["EarningsPerShareDiluted", "EarningsPerShareBasicAndDiluted"],
    format: "perShare",
    unit: "USD/shares",
  },
  operatingCashFlow: { label: "", tags: CASH_FLOW[0].tags },
  // Money spent is kept positive here.
  capex: { label: "", tags: CASH_FLOW[1].tags },
  rnd: { label: "", tags: RND },
  tax: { label: "", tags: ["IncomeTaxExpenseBenefit"] },
  dividends: { label: "", tags: CASH_FLOW[5].tags },
  buybacks: { label: "", tags: CASH_FLOW[6].tags },
  shares: {
    label: "",
    tags: ["WeightedAverageNumberOfDilutedSharesOutstanding", "WeightedAverageNumberOfSharesOutstandingBasic"],
    format: "shares",
    unit: "shares",
  },
  currentAssets: { label: "", tags: ["AssetsCurrent"] },
  currentLiabilities: { label: "", tags: ["LiabilitiesCurrent"] },
  cash: {
    label: "",
    tags: ["CashAndCashEquivalentsAtCarryingValue", "CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents"],
  },
  securities: {
    label: "",
    tags: ["MarketableSecuritiesCurrent", "ShortTermInvestments", "AvailableForSaleSecuritiesDebtSecuritiesCurrent"],
  },
  debtCurrent: { label: "", tags: DEBT_CURRENT },
  debtLong: { label: "", tags: DEBT_LONG },
  equity: {
    label: "",
    tags: ["StockholdersEquity", "StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest"],
  },
  assets: { label: "", tags: ["Assets"] },
};

export interface QuarterSeries {
  name: string;
  /** Quarter end dates, oldest first. */
  ends: string[];
  /** "Q3 FY2026" for each quarter. */
  labels: string[];
  series: Record<QuarterSeriesKey, (number | null)[]>;
  /** The last two full fiscal years as filed: [year before, last year]. */
  years?: { revenue: (number | null)[]; eps: (number | null)[] };
}

/** The last `count` quarters of the numbers the CH charts draw, oldest first. */
export function buildQuarterSeries(facts: SecCompanyFacts, count = 24): QuarterSeries | null {
  const ends = quarterEnds(facts).slice(-count);
  if (ends.length === 0) return null;
  const years = yearEnds(facts);
  const series = Object.fromEntries(
    Object.entries(QUARTER_SPECS).map(([key, spec]) => [key, buildRow(facts, ends, spec, "quarterly").values]),
  ) as Record<QuarterSeriesKey, (number | null)[]>;

  // Gross profit from revenue and cost when it isn't reported.
  const cost = buildRow(facts, ends, INCOME[1], "quarterly").values;
  series.grossProfit = series.grossProfit.map((g, i) =>
    g === null && series.revenue[i] !== null && cost[i] !== null ? series.revenue[i]! - cost[i]! : g,
  );

  // No long-term part filed: the total goes there, and the short-term part is already in it.
  const totalDebt = buildRow(facts, ends, { label: "", tags: DEBT_TOTAL }, "quarterly").values;
  const convertible = buildRow(facts, ends, { label: "", tags: ["ConvertibleDebt"] }, "quarterly").values;
  series.debtLong.forEach((v, i) => {
    // Smaller than the convertible notes alone: it's one loan, not the total (WhiteFiber).
    if (v !== null || totalDebt[i] === null || (convertible[i] ?? 0) > totalDebt[i]!) return;
    series.debtLong[i] = totalDebt[i];
    series.debtCurrent[i] = null;
  });

  const lastTwo = years.slice(-2);
  const yearly = (spec: RowSpec) => buildRow(facts, lastTwo, spec, "annual").values;
  return {
    name: facts.entityName,
    ends,
    labels: ends.map((end) => quarterLabel(end, years)),
    series,
    years: lastTwo.length === 2 ? { revenue: yearly(QUARTER_SPECS.revenue), eps: yearly(QUARTER_SPECS.eps) } : undefined,
  };
}
