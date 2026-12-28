// PROJ: a five-year share price projection, laid out like a spreadsheet.
//
// The first year is the company's actual last twelve months (from SEC
// filings). For each later year you type how much revenue and net income
// grow; for every year you type a low and a high P/E. The table works out
// the rest: net margin, EPS, a low and high share price, and the yearly
// return (CAGR) from today's price.
//
// Pure functions shared by the server and the browser, so they can be tested.

/** What the server sends: the company's actual numbers to start from. */
export interface ProjectionBase {
  symbol: string;
  name: string;
  logo: string | null;
  price: number;
  marketCap: number | null;
  /** Shares outstanding (kept the same in every year, like the original tool). */
  shares: number | null;
  /** Last twelve months, in dollars. */
  revenue: number | null;
  netIncome: number | null;
  /** The last quarter included, e.g. "Q3 FY2026". */
  through: string;
  /** The first column's year: the one its twelve months belong to (see `yearCovered`), not today's. */
  firstYear: number;
}

/** Number of year columns: the last twelve months and four more. */
export const YEARS = 5;

/**
 * The calendar year that most of the twelve months ending on `end`
 * ("2026-09-26") fall in. The first column is labelled with this rather than
 * today's year, so on January 1 it doesn't call last year's results the new
 * year's, or drop a year of saved growth that hasn't happened yet. It moves on
 * once filings cover more than half of the new year; an even split
 * (July–June) still counts as the earlier year.
 */
export function yearCovered(end: string): number {
  const middle = new Date(`${end}T00:00:00Z`);
  middle.setUTCDate(middle.getUTCDate() - 183);
  return middle.getUTCFullYear();
}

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
    const priceLow = eps * (parseNumber(inputs.peLow[i]) ?? 0);
    const priceHigh = eps * (parseNumber(inputs.peHigh[i]) ?? 0);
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
  inputs: ProjectionInputs;
  /** ISO time of the save. */
  savedAt: string;
  /** The first column's year when saved: a projection saved in 2026 starts at 2026. */
  firstYear: number;
}

export type SavedProjections = Record<string, SavedProjection>;

const isStringList = (v: unknown, length: number) =>
  Array.isArray(v) && v.length === length && v.every((x) => typeof x === "string");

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
    const i = v?.inputs as Partial<ProjectionInputs> | undefined;
    if (
      i &&
      isStringList(i.revGrowth, YEARS - 1) &&
      isStringList(i.niGrowth, YEARS - 1) &&
      isStringList(i.peLow, YEARS) &&
      isStringList(i.peHigh, YEARS) &&
      typeof v?.savedAt === "string" &&
      typeof v?.firstYear === "number"
    ) {
      out[symbol] = { inputs: i as ProjectionInputs, savedAt: v.savedAt, firstYear: v.firstYear };
    }
  }
  return out;
}

/**
 * A projection saved in an earlier year, moved to start at `firstYear`:
 * years that have passed drop off the left and empty years appear on the right.
 */
export function shiftToYear(saved: SavedProjection, firstYear: number): ProjectionInputs {
  const by = firstYear - saved.firstYear;
  if (by <= 0) return saved.inputs;
  const shift = (list: string[]) => [...list.slice(by), ...Array(Math.min(by, list.length)).fill("")].slice(0, list.length);
  const peLow = shift(saved.inputs.peLow);
  const peHigh = shift(saved.inputs.peHigh);
  return {
    revGrowth: shift(saved.inputs.revGrowth),
    niGrowth: shift(saved.inputs.niGrowth),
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
