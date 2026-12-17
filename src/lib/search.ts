// Ticker suggestions for the command bar.

export interface Suggestion {
  symbol: string;
  name: string;
}

interface RawResult {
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
