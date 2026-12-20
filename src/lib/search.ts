// Ticker suggestions for the command bar.

import { CRYPTO } from "./crypto";

export interface Suggestion {
  symbol: string;
  name: string;
}

export interface RawResult {
  description: string;
  displaySymbol: string;
  symbol: string;
  type: string;
}

const KINDS = new Set(["Common Stock", "ETP", "ADR", "REIT", "ETF"]);

/** US-listed stocks and funds, exact ticker match first, at most `limit`. */
export function buildSuggestions(query: string, raw: RawResult[], limit = 6): Suggestion[] {
  const q = query.toUpperCase();
  const seen = new Set<string>();
  return raw
    .filter((r) => KINDS.has(r.type) && /^[A-Z][A-Z0-9.-]{0,9}$/.test(r.symbol))
    .sort((a, b) => rank(a.symbol, q) - rank(b.symbol, q))
    .filter((r) => !seen.has(r.symbol) && seen.add(r.symbol))
    .slice(0, limit)
    .map((r) => ({ symbol: r.symbol, name: r.description }));
}

function rank(symbol: string, q: string): number {
  if (symbol === q) return 0;
  if (symbol.startsWith(q)) return 1;
  return 2;
}

/** One row of src/data/search-index.json: [ticker, company name], largest companies first. */
export type IndexRow = [symbol: string, name: string];

/**
 * Matches `query` against the saved SEC list: the exact ticker first, then tickers
 * that start with it, then companies with a name word that starts with it
 * ("APPLE" → AAPL). Within each group the list's order (largest first) is kept.
 */
export function searchIndex(query: string, index: readonly IndexRow[], limit = 6): Suggestion[] {
  const q = query.trim().toUpperCase();
  if (!q) return [];
  let exact: Suggestion | null = null;
  const prefix: Suggestion[] = [];
  const byName: Suggestion[] = [];
  for (const [symbol, name] of index) {
    if (symbol === q) exact = { symbol, name };
    else if (symbol.startsWith(q)) {
      if (prefix.length < limit) prefix.push({ symbol, name });
    } else if (byName.length < limit && (name.startsWith(q) || name.includes(` ${q}`))) {
      byName.push({ symbol, name });
    }
  }
  return [...(exact ? [exact] : []), ...prefix, ...byName].slice(0, limit);
}

/**
 * Suggestions for the command bar: Bitcoin and Ethereum on top when they match,
 * then the saved SEC list, and Finnhub only when that list finds nothing
 * (funds such as SPY, or brand-new listings).
 */
export async function findSuggestions(
  query: string,
  index: readonly IndexRow[],
  finnhubSearch: (q: string) => Promise<RawResult[]>,
  limit = 6,
): Promise<Suggestion[]> {
  const q = query.trim().toUpperCase();
  const crypto: Suggestion[] = Object.entries(CRYPTO)
    .filter(([sym, c]) => sym.startsWith(q) || c.name.toUpperCase().startsWith(q))
    .map(([sym, c]) => ({ symbol: sym, name: `${c.name.toUpperCase()} (CRYPTO)` }));
  let found = searchIndex(q, index, limit);
  if (found.length === 0) found = buildSuggestions(q, await finnhubSearch(q), limit);
  return [...crypto, ...found.filter((s) => !(s.symbol in CRYPTO))].slice(0, limit);
}
