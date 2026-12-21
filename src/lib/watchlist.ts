// The watchlist: tickers you saved, kept in this browser (localStorage).

import { isTicker } from "./commands";

import { HOLDING_SYMBOLS } from "./portfolio";

export const MAX_WATCHLIST = 200;

/** The "Drive" watchlist from Webull, copied on 2026-12-21, in its order. */
export const DRIVE_WATCHLIST = [
  "TTWO", "AMD", "ELF", "CELH", "ORCL", "TSM", "ASML", "ARM", "AVGO", "MRVL", "MU", "INTC",
  "QCOM", "TXN", "MPWR", "LRCX", "AMKR", "ASX", "ALAB", "SNDK", "CBRS", "ON", "NBIS", "CRWV",
  "IREN", "WULF", "APLD", "SMCI", "DELL", "ANET", "CSCO", "CIEN", "GLW", "LITE", "STX", "WDC",
  "VRT", "IBM", "PLTR", "CRWD", "NOW", "ADBE", "CRM", "SNOW", "DDOG", "PANW", "ZS", "WDAY",
  "INTU", "ZETA", "FIG", "TTD", "APP", "SHOP", "DUOL", "BSP", "RDDT", "PINS", "UBER", "DASH",
  "NFLX", "DIS", "IMAX", "FUBO", "GEV", "CEG", "VST", "OKLO", "XE", "BE", "FPS", "GNRC",
  "PWR", "CVX", "MP", "GE", "CAT", "HON", "MMM", "FDX", "AAL", "CPRT", "RKLB", "SPCX",
  "LMT", "JPM", "BAC", "C", "V", "MA", "AXP", "MCO", "ICE", "BN", "LMND", "PYPL",
  "SOFI", "HOOD", "FISV", "MS", "COST", "WMT", "PG", "PEP", "MCD", "CMG", "CAVA", "JMKE",
  "CASY", "HD", "WHR", "NKE", "LULU", "ONON", "ANF", "TPR", "ULTA", "EL", "BBW", "BBWI",
  "SN", "HNST", "WYNN", "RVLV", "KO", "BKNG", "LLY", "UNH", "HIMS", "OSCR", "ALC", "MRNA",
  "AAPL", "MSFT", "GOOGL", "AMZN", "META", "NVDA", "TSLA",
];

/** Starts as your holdings plus the Drive list. */
export const DEFAULT_WATCHLIST = [...new Set([...HOLDING_SYMBOLS, ...DRIVE_WATCHLIST])];

/** A saved list with the Drive list added at the end (no repeats) and SPY taken out. */
export function withDriveList(list: string[]): string[] {
  return [...new Set([...list.filter((t) => t !== "SPY"), ...DRIVE_WATCHLIST])].slice(0, MAX_WATCHLIST);
}

/**
 * The watchlist's tabs: the sector lists from Webull (copied 2026-12-21). A
 * ticker can be in more than one (NVDA is a chip maker and one of the Mag 7).
 * Tickers in none of them show under "Other".
 */
export const WATCH_GROUPS: { name: string; symbols: string[] }[] = [
  {
    name: "Semiconductors",
    symbols: [
      "NVDA", "AMD", "TSM", "ASML", "ARM", "AVGO", "MRVL", "MU", "INTC", "QCOM", "TXN", "MPWR",
      "LRCX", "AMKR", "ASX", "ALAB", "SNDK", "CBRS", "ON",
    ],
  },
  {
    name: "AI infra & hardware",
    symbols: [
      "NBIS", "CRWV", "IREN", "WULF", "APLD", "SMCI", "DELL", "ANET", "CSCO", "CIEN", "GLW", "LITE",
      "STX", "WDC", "VRT", "ORCL", "IBM",
    ],
  },
  {
    name: "Software",
    symbols: [
      "TTWO", "PLTR", "CRWD", "NOW", "ADBE", "CRM", "SNOW", "DDOG", "PANW", "ZS", "WDAY", "INTU",
      "ZETA", "FIG", "TTD", "APP", "SHOP", "DUOL", "BSP",
    ],
  },
  {
    name: "Internet & media",
    symbols: [
      "RDDT", "PINS", "UBER", "DASH", "NFLX", "DIS", "IMAX", "FUBO",
    ],
  },
  {
    name: "Power & energy",
    symbols: [
      "KMI", "GEV", "CEG", "VST", "OKLO", "XE", "BE", "FPS", "GNRC", "PWR", "CVX", "MP",
    ],
  },
  {
    name: "Industrials & space",
    symbols: [
      "RIVN", "GE", "CAT", "HON", "MMM", "FDX", "AAL", "CPRT", "RKLB", "SPCX", "LMT",
    ],
  },
  {
    name: "Financials & fintech",
    symbols: [
      "JPM", "BAC", "C", "V", "MA", "AXP", "MCO", "ICE", "BN", "LMND", "PYPL", "SOFI",
      "HOOD", "FISV", "MS",
    ],
  },
  {
    name: "Consumer",
    symbols: [
      "COST", "WMT", "PG", "PEP", "MCD", "CMG", "CAVA", "JMKE", "CASY", "HD", "WHR", "NKE",
      "LULU", "ONON", "ANF", "TPR", "ULTA", "EL", "BBW", "BBWI", "SN", "HNST", "WYNN", "RVLV",
      "KO", "BKNG",
    ],
  },
  {
    name: "Healthcare",
    symbols: [
      "LLY", "UNH", "HIMS", "OSCR", "ALC", "MRNA",
    ],
  },
  {
    name: "Mag 7",
    symbols: [
      "AAPL", "MSFT", "GOOGL", "AMZN", "META", "NVDA", "TSLA",
    ],
  },
];

export const ALL_TAB = "All";
export const HOLDINGS_TAB = "Holdings";
export const OTHER_TAB = "Other";

/** The tabs to show for a list: holdings first, then each group that has a ticker in it. */
export function watchTabs(list: string[]): string[] {
  const grouped = new Set(WATCH_GROUPS.flatMap((g) => g.symbols));
  return [
    HOLDINGS_TAB,
    ...WATCH_GROUPS.filter((g) => g.symbols.some((s) => list.includes(s))).map((g) => g.name),
    ...(list.some((s) => !grouped.has(s) && !HOLDING_SYMBOLS.includes(s)) ? [OTHER_TAB] : []),
    ALL_TAB,
  ];
}

/** The tickers of the list shown under one tab, in the list's order. */
export function tickersInTab(list: string[], tab: string): string[] {
  if (tab === ALL_TAB) return list;
  if (tab === HOLDINGS_TAB) return list.filter((s) => HOLDING_SYMBOLS.includes(s));
  if (tab === OTHER_TAB) {
    const grouped = new Set(WATCH_GROUPS.flatMap((g) => g.symbols));
    return list.filter((s) => !grouped.has(s) && !HOLDING_SYMBOLS.includes(s));
  }
  const group = WATCH_GROUPS.find((g) => g.name === tab);
  return group ? list.filter((s) => group.symbols.includes(s)) : [];
}

/** Adds a ticker at the top. Already there or invalid: unchanged. */
export function addTicker(list: string[], ticker: string): string[] {
  const t = ticker.trim().toUpperCase();
  if (!isTicker(t) || list.includes(t)) return list;
  return [t, ...list].slice(0, MAX_WATCHLIST);
}

export function removeTicker(list: string[], ticker: string): string[] {
  return list.filter((t) => t !== ticker);
}

/** Reads a saved list, ignoring anything broken or unexpected. */
export function parseWatchlist(saved: string | null): string[] {
  if (saved === null) return DEFAULT_WATCHLIST;
  try {
    const value: unknown = JSON.parse(saved);
    if (!Array.isArray(value)) return DEFAULT_WATCHLIST;
    return value
      .filter((t): t is string => typeof t === "string" && isTicker(t))
      .slice(0, MAX_WATCHLIST);
  } catch {
    return DEFAULT_WATCHLIST;
  }
}

/** One row of the watchlist screen, from /api/quotes. */
export interface WatchQuote {
  symbol: string;
  price: number | null;
  change: number | null;
  changePercent: number | null;
  high: number | null;
  low: number | null;
  previousClose: number | null;
  error?: string;
}
