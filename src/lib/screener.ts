// EQS, the stock screener: pick a sector, a company size, whether it pays a
// dividend and how much it swings, and get the US stocks that match.
// Pure functions (no network), so they can be tested. Data: FMP's company screener.

export const SECTORS = [
  "Technology",
  "Healthcare",
  "Financial Services",
  "Consumer Cyclical",
  "Consumer Defensive",
  "Communication Services",
  "Industrials",
  "Energy",
  "Utilities",
  "Real Estate",
  "Basic Materials",
] as const;

export const SIZES = {
  any: { label: "Any size" },
  small: { label: "Small ($300M–$2B)", min: 300e6, max: 2e9 },
  mid: { label: "Mid ($2B–$10B)", min: 2e9, max: 10e9 },
  large: { label: "Large ($10B–$200B)", min: 10e9, max: 200e9 },
  mega: { label: "Mega (over $200B)", min: 200e9 },
} as const;

export const DIVIDENDS = {
  any: "Dividend or not",
  yes: "Pays a dividend",
  no: "No dividend",
} as const;

export const SWINGS = {
  any: "Any swings",
  calm: "Calmer than the market",
  wild: "Wilder than the market",
} as const;

export type SizeKey = keyof typeof SIZES;
export type DividendKey = keyof typeof DIVIDENDS;
export type SwingKey = keyof typeof SWINGS;

export interface ScreenerFilters {
  sector: string; // "" for any
  size: SizeKey;
  dividend: DividendKey;
  swing: SwingKey;
}

export const DEFAULT_FILTERS: ScreenerFilters = {
  sector: "Technology",
  size: "large",
  dividend: "any",
  swing: "any",
};

const pick = <T extends string>(value: string | null, allowed: readonly T[], fallback: T): T =>
  allowed.includes(value as T) ? (value as T) : fallback;

/** Reads filters from a web address's ?sector=…&size=… part; unknown values become "any". */
export function parseFilters(params: URLSearchParams): ScreenerFilters {
  return {
    sector: pick(params.get("sector"), ["", ...SECTORS], ""),
    size: pick(params.get("size"), Object.keys(SIZES) as SizeKey[], "any"),
    dividend: pick(params.get("dividend"), Object.keys(DIVIDENDS) as DividendKey[], "any"),
    swing: pick(params.get("swing"), Object.keys(SWINGS) as SwingKey[], "any"),
  };
}

export function filtersToQuery(f: ScreenerFilters): string {
  return new URLSearchParams({
    sector: f.sector,
    size: f.size,
    dividend: f.dividend,
    swing: f.swing,
  }).toString();
}

/** The question for FMP. Only US stocks that trade today; no funds. */
export function screenerParams(f: ScreenerFilters): Record<string, string> {
  const params: Record<string, string> = {
    country: "US",
    isEtf: "false",
    isFund: "false",
    isActivelyTrading: "true",
    limit: "200",
  };
  if (f.sector) params.sector = f.sector;
  const size = SIZES[f.size];
  if ("min" in size) params.marketCapMoreThan = String(size.min);
  if ("max" in size) params.marketCapLowerThan = String(size.max);
  if (f.dividend === "yes") params.dividendMoreThan = "0";
  if (f.dividend === "no") params.dividendLowerThan = "0.0001";
  // Beta: how much a stock moves compared with the whole market (1 = the same).
  if (f.swing === "calm") params.betaLowerThan = "1";
  if (f.swing === "wild") params.betaMoreThan = "1.5";
  return params;
}

/** One company as FMP's screener gives it. */
export interface FmpScreenerItem {
  symbol: string;
  companyName: string;
  marketCap: number | null;
  sector: string | null;
  industry: string | null;
  beta: number | null;
  price: number | null;
  lastAnnualDividend: number | null;
  exchangeShortName?: string | null;
  exchange?: string | null;
}

export interface ScreenerRow {
  symbol: string;
  name: string;
  industry: string;
  price: number | null;
  marketCap: number | null;
  /** Yearly dividend as a percent of the price. */
  dividendYield: number | null;
  beta: number | null;
}

const MAIN_EXCHANGES = new Set(["NASDAQ", "NYSE", "AMEX"]);
export const MAX_ROWS = 50;

/** Main US exchanges only, largest companies first, at most 50. */
export function toScreenerRows(items: FmpScreenerItem[]): ScreenerRow[] {
  const seen = new Set<string>();
  return items
    .filter((i) => {
      const exchange = (i.exchangeShortName ?? i.exchange ?? "").toUpperCase();
      if (!MAIN_EXCHANGES.has(exchange) || seen.has(i.symbol)) return false;
      seen.add(i.symbol);
      return true;
    })
    .sort((a, b) => (b.marketCap ?? 0) - (a.marketCap ?? 0))
    .slice(0, MAX_ROWS)
    .map((i) => ({
      symbol: i.symbol,
      name: i.companyName,
      industry: i.industry ?? i.sector ?? "",
      price: i.price,
      marketCap: i.marketCap,
      dividendYield:
        i.price && i.lastAnnualDividend !== null ? (i.lastAnnualDividend / i.price) * 100 : null,
      beta: i.beta,
    }));
}
