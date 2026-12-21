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
