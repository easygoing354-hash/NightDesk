// MKT: the market at a glance. Indices and big ETFs, the 11 sectors with
// their biggest companies, and today's biggest gainers and losers.
//
// Finnhub's free plan has no index values (^GSPC etc.), so each index is
// followed through the big ETF that tracks it: SPY moves with the S&P 500.

/** One ticker with today's move. */
export interface MarketQuote {
  symbol: string;
  name: string;
  price: number | null;
  change: number | null;
  changePercent: number | null;
}

/** The indices and big ETFs at the top of MKT, in this order. */
export const INDEX_ETFS: { symbol: string; name: string }[] = [
  { symbol: "SPY", name: "S&P 500" },
  { symbol: "QQQ", name: "Nasdaq 100" },
  // No free index value for the Nasdaq Composite: ONEQ is the fund that tracks it.
  { symbol: "ONEQ", name: "Nasdaq Composite" },
  { symbol: "DIA", name: "Dow Jones" },
  { symbol: "IWM", name: "Russell 2000" },
  { symbol: "SMH", name: "Semiconductors" },
  { symbol: "VTI", name: "Total US market" },
  { symbol: "EWC", name: "Canada" },
  { symbol: "EFA", name: "Intl developed" },
  { symbol: "EEM", name: "Emerging markets" },
  { symbol: "TLT", name: "Long US bonds" },
  { symbol: "GLD", name: "Gold" },
];

/** The 11 sectors, each followed through its SPDR ETF, with its biggest companies. */
export const SECTORS: { etf: string; name: string; names: { symbol: string; name: string }[] }[] = [
  {
    etf: "XLK",
    name: "Technology",
    names: [
      { symbol: "NVDA", name: "NVIDIA" },
      { symbol: "AAPL", name: "Apple" },
      { symbol: "MSFT", name: "Microsoft" },
      { symbol: "AVGO", name: "Broadcom" },
      { symbol: "ORCL", name: "Oracle" },
      { symbol: "AMD", name: "AMD" },
    ],
  },
  {
    etf: "XLC",
    name: "Communication",
    names: [
      { symbol: "GOOGL", name: "Alphabet" },
      { symbol: "META", name: "Meta" },
      { symbol: "NFLX", name: "Netflix" },
      { symbol: "TMUS", name: "T-Mobile US" },
      { symbol: "DIS", name: "Disney" },
    ],
  },
  {
    etf: "XLY",
    name: "Consumer discretionary",
    names: [
      { symbol: "AMZN", name: "Amazon" },
      { symbol: "TSLA", name: "Tesla" },
      { symbol: "HD", name: "Home Depot" },
      { symbol: "MCD", name: "McDonald's" },
      { symbol: "BKNG", name: "Booking" },
    ],
  },
  {
    etf: "XLP",
    name: "Consumer staples",
    names: [
      { symbol: "WMT", name: "Walmart" },
      { symbol: "COST", name: "Costco" },
      { symbol: "PG", name: "Procter & Gamble" },
      { symbol: "KO", name: "Coca-Cola" },
      { symbol: "PEP", name: "PepsiCo" },
    ],
  },
  {
    etf: "XLF",
    name: "Financials",
    names: [
      { symbol: "BRK.B", name: "Berkshire Hathaway" },
      { symbol: "JPM", name: "JPMorgan Chase" },
      { symbol: "V", name: "Visa" },
      { symbol: "MA", name: "Mastercard" },
      { symbol: "BAC", name: "Bank of America" },
    ],
  },
  {
    etf: "XLV",
    name: "Health care",
    names: [
      { symbol: "LLY", name: "Eli Lilly" },
      { symbol: "JNJ", name: "Johnson & Johnson" },
      { symbol: "ABBV", name: "AbbVie" },
      { symbol: "UNH", name: "UnitedHealth" },
      { symbol: "MRK", name: "Merck" },
    ],
  },
  {
    etf: "XLI",
    name: "Industrials",
    names: [
      { symbol: "GE", name: "GE Aerospace" },
      { symbol: "CAT", name: "Caterpillar" },
      { symbol: "RTX", name: "RTX" },
      { symbol: "UBER", name: "Uber" },
      { symbol: "BA", name: "Boeing" },
    ],
  },
  {
    etf: "XLE",
    name: "Energy",
    names: [
      { symbol: "XOM", name: "Exxon Mobil" },
      { symbol: "CVX", name: "Chevron" },
      { symbol: "COP", name: "ConocoPhillips" },
      { symbol: "EOG", name: "EOG Resources" },
      { symbol: "SLB", name: "SLB" },
    ],
  },
  {
    etf: "XLU",
    name: "Utilities",
    names: [
      { symbol: "NEE", name: "NextEra Energy" },
      { symbol: "SO", name: "Southern Co." },
      { symbol: "DUK", name: "Duke Energy" },
      { symbol: "CEG", name: "Constellation Energy" },
      { symbol: "VST", name: "Vistra" },
    ],
  },
  {
    etf: "XLRE",
    name: "Real estate",
    names: [
      { symbol: "PLD", name: "Prologis" },
      { symbol: "AMT", name: "American Tower" },
      { symbol: "WELL", name: "Welltower" },
      { symbol: "EQIX", name: "Equinix" },
      { symbol: "SPG", name: "Simon Property" },
    ],
  },
  {
    etf: "XLB",
    name: "Materials",
    names: [
      { symbol: "LIN", name: "Linde" },
      { symbol: "SHW", name: "Sherwin-Williams" },
      { symbol: "ECL", name: "Ecolab" },
      { symbol: "APD", name: "Air Products" },
      { symbol: "NEM", name: "Newmont" },
    ],
  },
];

export function findSector(etf: string) {
  return SECTORS.find((s) => s.etf === etf.toUpperCase());
}

/**
 * Gainers and losers are picked from these: about 80 well-known US companies
 * worth roughly $10 billion or more. Every sector's biggest names (above),
 * plus popular mid-to-large names. Edit this list to change who can appear.
 */
export const EXTRA_MOVER_NAMES: { symbol: string; name: string }[] = [
  { symbol: "PLTR", name: "Palantir" },
  { symbol: "CRM", name: "Salesforce" },
  { symbol: "ADBE", name: "Adobe" },
  { symbol: "INTC", name: "Intel" },
  { symbol: "QCOM", name: "Qualcomm" },
  { symbol: "MU", name: "Micron" },
  { symbol: "CSCO", name: "Cisco" },
  { symbol: "IBM", name: "IBM" },
  { symbol: "NOW", name: "ServiceNow" },
  { symbol: "PANW", name: "Palo Alto Networks" },
  { symbol: "CRWD", name: "CrowdStrike" },
  { symbol: "PYPL", name: "PayPal" },
  { symbol: "COIN", name: "Coinbase" },
  { symbol: "HOOD", name: "Robinhood" },
  { symbol: "GS", name: "Goldman Sachs" },
  { symbol: "WFC", name: "Wells Fargo" },
  { symbol: "PFE", name: "Pfizer" },
  { symbol: "NKE", name: "Nike" },
  { symbol: "SBUX", name: "Starbucks" },
  { symbol: "LOW", name: "Lowe's" },
  { symbol: "F", name: "Ford" },
  { symbol: "GM", name: "General Motors" },
  { symbol: "ABNB", name: "Airbnb" },
  { symbol: "DAL", name: "Delta Air Lines" },
];

export const MOVER_NAMES: { symbol: string; name: string }[] = [
  ...SECTORS.flatMap((s) => s.names),
  ...EXTRA_MOVER_NAMES,
];

/** How many companies the movers are fetched in at a time (one Finnhub call each). */
export const MOVER_GROUP_SIZE = 20;
/** Each group is refreshed every 5 minutes, the groups 75 seconds apart. */
export const MOVER_REFRESH_MS = 5 * 60_000;

/** MOVER_NAMES in groups of MOVER_GROUP_SIZE. */
export function moverGroups(list = MOVER_NAMES, size = MOVER_GROUP_SIZE) {
  const groups: { symbol: string; name: string }[][] = [];
  for (let i = 0; i < list.length; i += size) groups.push(list.slice(i, i + size));
  return groups;
}

/**
 * Which 5-minute slot a group is in. Group 1's slots start 75 seconds after
 * group 0's, and so on, so the groups are never all refreshed at once: about
 * 20 Finnhub calls every 75 seconds instead of 80 in one go.
 */
export function moverSlot(group: number, groupCount: number, now: number): number {
  const offset = (group * MOVER_REFRESH_MS) / Math.max(groupCount, 1);
  return Math.floor((now + offset) / MOVER_REFRESH_MS);
}

/** Highest percent change first; tickers with no change go last. */
export function byChange(quotes: MarketQuote[]): MarketQuote[] {
  return [...quotes].sort(
    (a, b) => (b.changePercent ?? -Infinity) - (a.changePercent ?? -Infinity),
  );
}

export interface Movers {
  gainers: MarketQuote[];
  losers: MarketQuote[];
  /** How many companies the movers were picked from. */
  companies: number;
  /** Companies still loading (only right after a restart); the rest are shown. */
  loading: number;
}

/** Gainers (up today, biggest first) and losers (down today, biggest drop first). */
export function pickMovers(quotes: MarketQuote[], count = 10): Pick<Movers, "gainers" | "losers"> {
  const sorted = byChange(quotes.filter((q) => q.changePercent !== null && q.price !== null));
  return {
    gainers: sorted.filter((q) => q.changePercent! > 0).slice(0, count),
    losers: sorted
      .filter((q) => q.changePercent! < 0)
      .reverse()
      .slice(0, count),
  };
}

/**
 * The VIX, the market's "fear gauge": how much movement traders expect in the
 * S&P 500 over the next month. Rising VIX = worried market (bad for stocks).
 */
export interface VixQuote {
  level: number;
  change: number | null;
  changePercent: number | null;
  /** fmp: FMP's ^VIX quote. cboe: Cboe's free delayed quote. vixy: the VIXY ETF (Finnhub). */
  source: "fmp" | "cboe" | "vixy";
}

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** FMP's /quote?symbol=^VIX answer → VixQuote, or null if it isn't one. */
export function vixFromFmp(body: unknown): VixQuote | null {
  const row = Array.isArray(body) ? body[0] : null;
  if (!row || typeof row !== "object") return null;
  const r = row as Record<string, unknown>;
  const level = num(r.price);
  if (!level) return null;
  return {
    level,
    change: num(r.change),
    // The newer FMP API says changePercentage, the older changesPercentage.
    changePercent: num(r.changePercentage) ?? num(r.changesPercentage),
    source: "fmp",
  };
}

/** Cboe's delayed quote (…/delayed_quotes/quotes/_VIX.json) → VixQuote, or null. */
export function vixFromCboe(body: unknown): VixQuote | null {
  const data = body && typeof body === "object" ? (body as { data?: unknown }).data : null;
  if (!data || typeof data !== "object") return null;
  const d = data as Record<string, unknown>;
  const level = num(d.current_price) ?? num(d.close);
  if (!level) return null;
  return {
    level,
    change: num(d.price_change),
    changePercent: num(d.price_change_percent),
    source: "cboe",
  };
}

/**
 * A VIX move counted the way a stock's is for its colour: flipped, because a
 * rising VIX is bad news for stocks (red) and a falling one good news (green).
 */
export function vixColourValue(changePercent: number | null): number | null {
  return changePercent === null ? null : -changePercent;
}
