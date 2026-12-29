// PROJ: a five-year share price projection, laid out like a spreadsheet.
//
// The first year is the current calendar year on a non-GAAP basis: the quarters
// already reported plus analysts' average estimates for the rest. For each later year you type how much revenue and net income
// grow; for every year you type a low and a high P/E. The table works out
// the rest: net margin, EPS, a low and high share price, and the yearly
// return (CAGR) from today's price. Each stock has three of these tables:
// a bearish, a base and a bullish case.
//
// Pure functions shared by the server and the browser, so they can be tested.

/** What the server sends: the numbers to start from. */
export interface ProjectionBase {
  symbol: string;
  name: string;
  logo: string | null;
  price: number;
  marketCap: number | null;
  /** Diluted shares from the latest filing (kept the same in every year), else shares outstanding. */
  shares: number | null;
  sharesAre: "diluted" | "outstanding";
  /** The first column, in dollars. */
  revenue: number | null;
  /** EPS × shares when non-GAAP; else SEC net income after preferred shareholders' cut. */
  netIncome: number | null;
  /** "nongaap": the companies' own adjusted EPS. "gaap": SEC net income, when there's no non-GAAP EPS. */
  earnings: "nongaap" | "gaap";
  /** What the first column adds up. */
  covers: Covers;
  /** The first column's year. */
  firstYear: number;
}

/**
 * "year": a full calendar year, quarters already reported plus analysts'
 * average estimates for the rest. "trailing": the last four reported quarters.
 */
export type Covers =
  | { kind: "year"; reported: number; estimated: number; through: string }
  | { kind: "trailing"; through: string };

/** One reported quarter's EPS as Finnhub gives it: the figure analysts' estimates are compared with. */
export interface QuarterEps {
  /** The calendar quarter's end, even for a quarter that ends a month earlier (Oracle's November is 12-31). */
  period: string;
  actual: number | null;
  /** The company's own fiscal quarter. */
  year?: number;
  quarter?: number;
}

/** One row of Finnhub's earnings calendar, by fiscal quarter. */
export interface QuarterForecast {
  year?: number;
  quarter?: number;
  epsEstimate?: number | null;
  revenueEstimate?: number | null;
  revenueActual?: number | null;
}

/**
 * The share count to divide by. Diluted shares count stock awards and convertibles, as the
 * companies' own EPS does. A figure far from the shares outstanding is out of date (a stock
 * split) or covers one share class only. Finnhub's outstanding count can itself be old
 * (Hut 8), so its market cap ÷ price is a second check.
 */
export function pickShares(
  diluted: number | null,
  outstanding: number | null,
  marketCap: number | null,
  price: number,
): Pick<ProjectionBase, "shares" | "sharesAre"> {
  const near = (count: number | null) =>
    !!diluted && !!count && diluted / count > 0.8 && diluted / count < 1.25;
  return near(outstanding) || near(marketCap && marketCap / price)
    ? { shares: diluted, sharesAre: "diluted" }
    : { shares: outstanding, sharesAre: "outstanding" };
}

const DAY = 86_400_000;
/** Quarters counted from year 0, so the next quarter is always one more. */
const quarterNumber = (year: number, quarter: number) => year * 4 + quarter - 1;

/** The calendar quarter a period ends in. A week's slack: a quarter ending January 2 is Q4's. */
export function calendarQuarter(end: string): number {
  const date = new Date(new Date(end).getTime() - 7 * DAY);
  return quarterNumber(date.getUTCFullYear(), Math.floor(date.getUTCMonth() / 3) + 1);
}

/** The last four reported quarters, oldest first. Null unless they're in a row and the newest is recent. */
function lastFour(quarters: QuarterEps[], today: Date): (QuarterEps & { actual: number; at: number })[] | null {
  const last = quarters
    .filter((q) => q.actual !== null)
    .map((q) => ({ ...q, at: calendarQuarter(q.period) }))
    .sort((a, b) => a.at - b.at)
    .slice(-4);
  if (last.length < 4 || !last.every((q, i) => q.at === last[0].at + i)) return null;
  if (today.getTime() - new Date(last[3].period).getTime() > 200 * DAY) return null;
  return last as (QuarterEps & { actual: number; at: number })[];
}

/**
 * Whether "reported" EPS is really the filings' GAAP EPS, not an adjusted one: the same
 * to the cent in every quarter (IREN, Cipher); or, for a company losing money, the total and
 * at least two quarters within 10% (TeraWulf, Core Scientific, where warrants swing the
 * numbers a little). Rivian's and CoreWeave's adjusted losses are further off than that.
 */
export function isFiledEps(quarters: { reported: number; filed: number | null | undefined }[]): boolean {
  if (quarters.length === 0 || quarters.some((q) => q.filed == null)) return false;
  const pairs = quarters.map((q) => [q.reported, q.filed as number]);
  if (pairs.every(([a, b]) => Math.abs(a - b) < 0.006)) return true;
  const total = pairs.reduce(([x, y], [a, b]) => [x + a, y + b], [0, 0]);
  const close = ([a, b]: number[]) => Math.abs(a - b) <= Math.abs(b) * 0.1;
  return total[1] < 0 && close(total) && pairs.filter(close).length >= 2;
}

export interface FirstYear {
  year: number;
  eps: number;
  revenue: number;
  covers: Covers;
  /**
   * Set when the reported EPS is just the filings' GAAP EPS (TeraWulf,
   * Core Scientific): the net income filed so far, and the estimates' EPS.
   */
  gaap: { filedIncome: number; estimatedEps: number } | null;
}

/**
 * The first column on a non-GAAP basis: the calendar year of the newest reported
 * quarter (reported quarters plus analysts' average estimates for the ones still
 * to come), else the last four reported quarters. EPS and revenue always cover
 * the same quarters. Null when a number is missing, so nothing is filled in with
 * a guess.
 */
export function nonGaapYear(
  quarters: QuarterEps[],
  forecasts: QuarterForecast[],
  filed: { end: string; revenue: number | null; eps?: number | null; netIncome?: number | null }[],
  today: Date,
): FirstYear | null {
  const last = lastFour(quarters, today);
  const newest = last?.[3];
  if (!last || !newest?.year || !newest.quarter) return null;

  // Forecasts carry only the company's fiscal quarter: count from the newest reported one.
  const offset = newest.at - quarterNumber(newest.year, newest.quarter);
  const forecastFor = new Map<number, QuarterForecast>();
  for (const f of forecasts) {
    if (!f.year || !f.quarter) continue;
    // The calendar can list a quarter twice: a row with numbers beats an empty one.
    const at = quarterNumber(f.year, f.quarter) + offset;
    const seen = forecastFor.get(at);
    forecastFor.set(at, {
      epsEstimate: f.epsEstimate ?? seen?.epsEstimate,
      revenueEstimate: f.revenueEstimate ?? seen?.revenueEstimate,
      revenueActual: f.revenueActual ?? seen?.revenueActual,
    });
  }
  const filedFor = new Map(filed.map((q) => [calendarQuarter(q.end), q]));

  const sameAsFiled = (first: number) =>
    isFiledEps(last.filter((q) => q.at >= first).map((q) => ({ reported: q.actual, filed: filedFor.get(q.at)?.eps })));

  const addUp = (first: number) => {
    let eps = 0;
    let revenue = 0;
    // GAAP quarters add up in dollars: the share count behind each EPS can differ a lot.
    let filedIncome: number | null = 0;
    let estimatedEps = 0;
    for (let at = first; at < first + 4; at++) {
      const forecast = forecastFor.get(at);
      const isReported = at <= newest.at;
      const quarterEps = isReported ? last.find((q) => q.at === at)?.actual : forecast?.epsEstimate;
      const quarterRevenue = isReported
        ? (filedFor.get(at)?.revenue ?? forecast?.revenueActual)
        : forecast?.revenueEstimate;
      if (quarterEps == null || quarterRevenue == null) return null;
      eps += quarterEps;
      revenue += quarterRevenue;
      const income = filedFor.get(at)?.netIncome;
      if (!isReported) estimatedEps += quarterEps;
      else filedIncome = filedIncome === null || income == null ? null : filedIncome + income;
    }
    const gaap = sameAsFiled(first) && filedIncome !== null ? { filedIncome, estimatedEps } : null;
    return { eps, revenue, gaap };
  };

  const through = filedFor.get(newest.at)?.end ?? newest.period;
  const year = Math.floor(newest.at / 4);
  const full = addUp(year * 4);
  if (full) {
    const reported = newest.at - year * 4 + 1;
    return { year, ...full, covers: { kind: "year", reported, estimated: 4 - reported, through } };
  }
  const trailing = addUp(newest.at - 3);
  return trailing && { year: yearCovered(through), ...trailing, covers: { kind: "trailing", through } };
}

/**
 * The calendar year that most of the twelve months ending on `end`
 * ("2026-09-26") fall in; an even split (July–June) counts as the earlier year.
 */
export function yearCovered(end: string): number {
  const middle = new Date(`${end}T00:00:00Z`);
  middle.setUTCDate(middle.getUTCDate() - 183);
  return middle.getUTCFullYear();
}

/** Number of year columns: this year and four more. */
export const YEARS = 5;

/** Defaults for the first year's P/E, as in the original tool. */
export const DEFAULT_PE_LOW = "20";
export const DEFAULT_PE_HIGH = "30";

/**
 * What you type, kept as text so half-typed numbers ("-", "1.") survive.
 * Growth has one entry per later year (YEARS - 1); P/E one per year.
 */
export interface ProjectionInputs {
  revGrowth: string[];
  niGrowth: string[];
  peLow: string[];
  peHigh: string[];
}

export function emptyInputs(): ProjectionInputs {
  return {
    revGrowth: Array(YEARS - 1).fill(""),
    niGrowth: Array(YEARS - 1).fill(""),
    peLow: [DEFAULT_PE_LOW, ...Array(YEARS - 1).fill("")],
    peHigh: [DEFAULT_PE_HIGH, ...Array(YEARS - 1).fill("")],
  };
}

/** The three versions of a projection, in the order they're shown. */
export const CASES = ["bear", "base", "bull"] as const;
export type ProjectionCase = (typeof CASES)[number];
export type ProjectionCases = Record<ProjectionCase, ProjectionInputs>;

export function emptyCases(): ProjectionCases {
  return { bear: emptyInputs(), base: emptyInputs(), bull: emptyInputs() };
}

/** True when nothing has been typed: every box is empty or still at its default P/E. */
export function isBlank(inputs: ProjectionInputs): boolean {
  const empty = emptyInputs();
  return (Object.keys(empty) as (keyof ProjectionInputs)[]).every((field) =>
    empty[field].every((value, i) => value === inputs[field][i]),
  );
}

/** "35", "35%", " 1,000 " → number; anything else (including empty) → null. */
export function parseNumber(text: string | undefined): number | null {
  if (!text) return null;
  const cleaned = text.replace(/[%,$\s]/g, "");
  if (cleaned === "" || cleaned === "-" || cleaned === ".") return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

/** One column of the table. */
export interface ProjectionYear {
  year: number;
  revenue: number;
  netIncome: number;
  /** Net income ÷ revenue, in percent. */
  margin: number;
  eps: number;
  priceLow: number;
  priceHigh: number;
  /** Yearly return from today's price, in percent; null where the original tool shows nothing. */
  cagrLow: number | null;
  cagrHigh: number | null;
}

/** The yearly return is shown from the third column on, as in the original tool. */
export const FIRST_CAGR_COLUMN = 2;

/**
 * Yearly return to get from `from` to `to` in `years` years, in percent.
 * A price of zero or less (nothing entered yet) shows as 0%.
 */
export function cagr(from: number, to: number, years: number): number {
  if (from <= 0 || to <= 0 || years <= 0) return 0;
  return ((to / from) ** (1 / years) - 1) * 100;
}

/**
 * Works out every column. Like the original tool, a year whose growth
 * isn't entered yet shows $0, and so does every year after it.
 *
 * @param entryPrice the price the returns start from (today's price).
 */
export function project(
  base: Pick<ProjectionBase, "revenue" | "netIncome" | "shares" | "firstYear">,
  inputs: ProjectionInputs,
  entryPrice: number,
): ProjectionYear[] {
  const shares = base.shares ?? 0;
  const columns: ProjectionYear[] = [];

  for (let i = 0; i < YEARS; i++) {
    const previous = columns[i - 1];
    const revenue =
      i === 0 ? (base.revenue ?? 0) : grow(previous.revenue, parseNumber(inputs.revGrowth[i - 1]));
    const netIncome =
      i === 0 ? (base.netIncome ?? 0) : grow(previous.netIncome, parseNumber(inputs.niGrowth[i - 1]));
    const eps = shares > 0 ? netIncome / shares : 0;
    // A P/E below zero means nothing (and would turn a loss into a price).
    const priceLow = eps * Math.max(0, parseNumber(inputs.peLow[i]) ?? 0);
    const priceHigh = eps * Math.max(0, parseNumber(inputs.peHigh[i]) ?? 0);
    columns.push({
      year: base.firstYear + i,
      revenue,
      netIncome,
      margin: revenue !== 0 ? (netIncome / revenue) * 100 : 0,
      eps,
      // A negative EPS can't be priced with a P/E: show $0, like an empty year.
      priceLow: Math.max(0, priceLow),
      priceHigh: Math.max(0, priceHigh),
      cagrLow: i >= FIRST_CAGR_COLUMN ? cagr(entryPrice, Math.max(0, priceLow), i) : null,
      cagrHigh: i >= FIRST_CAGR_COLUMN ? cagr(entryPrice, Math.max(0, priceHigh), i) : null,
    });
  }
  return columns;
}

/**
 * Last year's number grown by `percent`. Growth on a loss moves it toward
 * profit (−100 grown 50% → −50), which is how people read "50% better".
 */
function grow(last: number, percent: number | null): number {
  if (percent === null || last === 0) return 0;
  return last + Math.abs(last) * (percent / 100);
}

/**
 * Where a case ends up: the last year that's filled in (net income growth for
 * every year up to it, and a P/E). Its price can be $0: still losing money.
 * Null until a year after the first is filled in (the first is only today's
 * results at the default P/E).
 */
export function outlook(years: ProjectionYear[], inputs: ProjectionInputs): ProjectionYear | null {
  let end: ProjectionYear | null = null;
  for (let i = 1; i < years.length; i++) {
    if (parseNumber(inputs.niGrowth[i - 1]) === null) break;
    if (parseNumber(inputs.peLow[i]) !== null || parseNumber(inputs.peHigh[i]) !== null) end = years[i];
  }
  return end;
}

/** "$26,642,000,000" */
export function wholeDollars(value: number): string {
  const sign = value < 0 ? "-" : "";
  return `${sign}$${Math.round(Math.abs(value)).toLocaleString("en-US")}`;
}

/** "$18.30" */
export function dollarsAndCents(value: number): string {
  const sign = value < 0 ? "-" : "";
  return `${sign}$${Math.abs(value).toFixed(2)}`;
}

/** "27%" */
export function wholePercent(value: number): string {
  return `${Math.round(value)}%`;
}

// ---- Saving (in this browser) -------------------------------------------

export interface SavedProjection {
  /** The base case. Saves from before there were three cases have only this one. */
  inputs: ProjectionInputs;
  /** The other two cases, left out while nothing is typed in them. */
  bear?: ProjectionInputs;
  bull?: ProjectionInputs;
  /** ISO time of the save. */
  savedAt: string;
  /** The first column's year when saved: a projection saved in 2026 starts at 2026. */
  firstYear: number;
  /** What the growth and P/E entries were typed against. Saves from before this was kept: GAAP. */
  earnings?: ProjectionBase["earnings"];
}

export type SavedProjections = Record<string, SavedProjection>;

const isStringList = (v: unknown, length: number) =>
  Array.isArray(v) && v.length === length && v.every((x) => typeof x === "string");

function isInputs(value: unknown): value is ProjectionInputs {
  const i = value as Partial<ProjectionInputs> | null | undefined;
  return (
    !!i &&
    isStringList(i.revGrowth, YEARS - 1) &&
    isStringList(i.niGrowth, YEARS - 1) &&
    isStringList(i.peLow, YEARS) &&
    isStringList(i.peHigh, YEARS)
  );
}

/** What to save for a stock's three cases. */
export function toSaved(
  cases: ProjectionCases,
  { firstYear, earnings }: Pick<ProjectionBase, "firstYear" | "earnings">,
  now: Date,
): SavedProjection {
  return {
    inputs: cases.base,
    ...(!isBlank(cases.bear) && { bear: cases.bear }),
    ...(!isBlank(cases.bull) && { bull: cases.bull }),
    firstYear,
    earnings,
    savedAt: now.toISOString(),
  };
}

/**
 * The stored text with one stock's save changed (or removed, with null). Every
 * other stock is kept exactly as stored, even one this version can't read.
 * Null when the text can't be read at all, so it isn't overwritten unnoticed.
 */
export function withSaved(raw: string | null, symbol: string, saved: SavedProjection | null): string | null {
  let all: unknown = {};
  try {
    all = JSON.parse(raw || "{}");
  } catch {
    return null;
  }
  if (!all || typeof all !== "object" || Array.isArray(all)) return null;
  const next = { ...(all as Record<string, unknown>) };
  if (saved) next[symbol] = saved;
  else delete next[symbol];
  return JSON.stringify(next);
}

/**
 * The stored text with ready-made projections added for stocks that have no save yet:
 * the owner's own are never changed. Null when the text can't be read.
 */
export function withStarters(raw: string | null, starters: SavedProjections): string | null {
  let next = raw;
  for (const [symbol, saved] of Object.entries(starters)) {
    // An unreadable store fails here, before anything is added.
    const same = withSaved(next, symbol, saved);
    if (same === null) return null;
    if (!Object.hasOwn(JSON.parse(next || "{}"), symbol)) next = same;
  }
  return next;
}

// Ready-made projections taken out again on 2026-12-29: the owner only meant CoreWeave and IREN.
const REMOVED_STARTERS = ["APLD", "WULF", "CIFR", "CORZ", "HUT"];
const STARTER_SAVED_AT = "2026-12-28T23:00:00.000Z";

/**
 * The stored text without those. Only a copy still carrying the ready-made ones' own
 * time goes: saving one yourself changes the time, so your version stays.
 * Null when the text can't be read.
 */
export function withoutRemovedStarters(raw: string | null): string | null {
  if (withSaved(raw, "", null) === null) return null;
  const all = JSON.parse(raw || "{}") as Record<string, Partial<SavedProjection> | null>;
  const gone = REMOVED_STARTERS.filter((symbol) => all[symbol]?.savedAt === STARTER_SAVED_AT);
  return gone.reduce<string | null>((text, symbol) => withSaved(text, symbol, null), raw || "{}");
}

/** Reads saved projections; anything broken is skipped. */
export function parseSaved(raw: string | null): SavedProjections {
  if (!raw) return {};
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return {};
  }
  if (!data || typeof data !== "object") return {};
  const out: SavedProjections = {};
  for (const [symbol, value] of Object.entries(data as Record<string, unknown>)) {
    const v = value as Partial<SavedProjection> | null;
    if (v && isInputs(v.inputs) && typeof v.savedAt === "string" && typeof v.firstYear === "number") {
      out[symbol] = {
        inputs: v.inputs,
        ...(isInputs(v.bear) && { bear: v.bear }),
        ...(isInputs(v.bull) && { bull: v.bull }),
        savedAt: v.savedAt,
        firstYear: v.firstYear,
        ...((v.earnings === "gaap" || v.earnings === "nongaap") && { earnings: v.earnings }),
      };
    }
  }
  return out;
}

/**
 * A projection saved in an earlier year, moved to start at `firstYear`:
 * years that have passed drop off the left and empty years appear on the right.
 * If the first column has moved back a year, the reverse, so entries keep their years.
 */
export function shiftToYear(saved: SavedProjection, firstYear: number): ProjectionCases {
  const cases = { bear: saved.bear ?? emptyInputs(), base: saved.inputs, bull: saved.bull ?? emptyInputs() };
  return shiftCases(cases, firstYear - saved.firstYear);
}

/** All three cases moved `by` years, so each entry stays with its year. */
export function shiftCases(cases: ProjectionCases, by: number): ProjectionCases {
  return {
    bear: shiftInputs(cases.bear, by),
    base: shiftInputs(cases.base, by),
    bull: shiftInputs(cases.bull, by),
  };
}

function shiftInputs(inputs: ProjectionInputs, by: number): ProjectionInputs {
  if (by === 0) return inputs;
  const shift = (list: string[]) =>
    by < 0 ? [...Array(Math.min(-by, list.length)).fill(""), ...list].slice(0, list.length) : [...list.slice(by), ...Array(Math.min(by, list.length)).fill("")].slice(0, list.length);
  const peLow = shift(inputs.peLow);
  const peHigh = shift(inputs.peHigh);
  return {
    revGrowth: shift(inputs.revGrowth),
    niGrowth: shift(inputs.niGrowth),
    peLow: [peLow[0] || DEFAULT_PE_LOW, ...peLow.slice(1)],
    peHigh: [peHigh[0] || DEFAULT_PE_HIGH, ...peHigh.slice(1)],
  };
}

/**
 * Which "ENTER VALUES" box Enter moves to. Boxes are counted row by row, left
 * to right, so the next one is to the right, or the next row's first box.
 * Shift+Enter (back) goes one the other way. Stays put at either end.
 */
export function nextEntryIndex(current: number, count: number, back: boolean): number {
  if (count <= 0 || current < 0) return -1;
  const next = current + (back ? -1 : 1);
  return Math.min(Math.max(next, 0), count - 1);
}
