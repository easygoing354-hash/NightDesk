// The watchlist: tickers you saved, kept in this browser (localStorage).

import { isTicker } from "./commands";

export const MAX_WATCHLIST = 30;
import { HOLDING_SYMBOLS } from "./portfolio";

/** Starts as your holdings plus the S&P 500 fund, for context. */
export const DEFAULT_WATCHLIST = [...HOLDING_SYMBOLS, "SPY"];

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
