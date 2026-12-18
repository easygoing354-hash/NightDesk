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
  { symbol: "DIA", name: "Dow Jones" },
  { symbol: "IWM", name: "Russell 2000" },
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
 * When the whole-market list of movers isn't available, movers are picked
 * from these: the three biggest companies of every sector (33 in all).
 */
export const BIG_NAMES = SECTORS.flatMap((s) => s.names.slice(0, 3));

/** Highest percent change first; tickers with no change go last. */
export function byChange(quotes: MarketQuote[]): MarketQuote[] {
  return [...quotes].sort(
    (a, b) => (b.changePercent ?? -Infinity) - (a.changePercent ?? -Infinity),
  );
}

export interface Movers {
  /** "market": all US stocks (FMP). "big-names": only BIG_NAMES (Finnhub). */
  source: "market" | "big-names";
  gainers: MarketQuote[];
  losers: MarketQuote[];
}

/** Gainers (up today, biggest first) and losers (down today, biggest drop first). */
export function pickMovers(quotes: MarketQuote[], count = 10): Omit<Movers, "source"> {
  const sorted = byChange(quotes.filter((q) => q.changePercent !== null && q.price !== null));
  return {
    gainers: sorted.filter((q) => q.changePercent! > 0).slice(0, count),
    losers: sorted
      .filter((q) => q.changePercent! < 0)
      .reverse()
      .slice(0, count),
  };
}

/** One stock from FMP's /biggest-gainers or /biggest-losers. */
export interface FmpMover {
  symbol?: string;
  name?: string;
  price?: number;
  change?: number;
  changesPercentage?: number;
  exchange?: string;
}

// Big US exchanges only: skips OTC penny stocks that "gain 9,900%".
const LISTED = new Set(["NASDAQ", "NYSE", "AMEX", "NYSEARCA", "NYSE ARCA", "NYSE AMERICAN"]);
// Stocks under a dollar swing wildly and are rarely what you want to see.
const MIN_PRICE = 1;
// A jump this big is nearly always a share split the data hasn't caught up with.
const MAX_MOVE = 300;
// Funds aren't companies: ETFs, ETNs, mutual funds, leveraged "3X" products.
const FUND_NAME = /\b(ETF|ETN|Fund|\d(\.\d)?X)\b/i;
// Mutual fund tickers are five letters ending in X (e.g. MWEFX).
const MUTUAL_FUND = /^[A-Z]{4}X$/;

/** FMP's list → clean MarketQuotes: listed companies over $1, sorted by size of the move. */
export function fromFmpMovers(items: FmpMover[], direction: "up" | "down", count = 10): MarketQuote[] {
  const rows = items
    .filter(
      (i) =>
        typeof i.symbol === "string" &&
        typeof i.price === "number" &&
        i.price >= MIN_PRICE &&
        typeof i.changesPercentage === "number" &&
        Math.abs(i.changesPercentage) <= MAX_MOVE &&
        !MUTUAL_FUND.test(i.symbol) &&
        !FUND_NAME.test(i.name ?? "") &&
        (!i.exchange || LISTED.has(i.exchange.toUpperCase())),
    )
    .map((i) => ({
      symbol: i.symbol!,
      name: i.name ?? i.symbol!,
      price: i.price!,
      change: typeof i.change === "number" ? i.change : null,
      changePercent: i.changesPercentage!,
    }));
  const sorted = byChange(rows);
  return (direction === "up" ? sorted : sorted.reverse()).slice(0, count);
}
