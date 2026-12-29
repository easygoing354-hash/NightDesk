// Server only: a stock's EPS against analysts' estimates, one source for every
// screen (the stock page's EPS chart and EXP's "beat" slide), so they agree.
// Only numbers that can be trusted: see trustedEps.

import checkedEps from "../data/checked-eps.json";
import { getEarningsHistory, hasAlphaVantageKey } from "./alphavantage";
import { TimedCache } from "./data-error";
import { getEarningsSurprises } from "./finnhub";
import { buildEpsHistory, buildEpsResults, trustedEps, type EpsResult } from "./stock";

// Alpha Vantage's own answers are kept a day (alphavantage.ts); an hour here, so new results show the same day.
const epsHistory = new TimedCache<EpsResult[]>(60 * 60 * 1000, 300);

/**
 * The last four quarters from Finnhub, and up to 16 for stocks whose older EPS was
 * checked against the company's releases. Without Finnhub, only the checked ones.
 */
export async function getEps(symbol: string): Promise<EpsResult[]> {
  const hit = epsHistory.get(symbol);
  if (hit) return hit;
  const checked = (checkedEps as Record<string, Record<string, number>>)[symbol];
  const [recent, long] = await Promise.allSettled([
    getEarningsSurprises(symbol),
    hasAlphaVantageKey() ? getEarningsHistory(symbol) : Promise.resolve([]),
  ]);
  if (long.status === "rejected") {
    const err = long.reason;
    console.warn("Alpha Vantage EPS history failed", symbol, err instanceof Error ? err.message : err);
  }
  const history = long.status === "fulfilled" ? buildEpsHistory(long.value) : [];
  if (recent.status === "rejected" && (!checked || history.length === 0)) throw recent.reason;

  const newest = recent.status === "fulfilled" && Array.isArray(recent.value) ? buildEpsResults(recent.value) : [];
  const results = trustedEps(history, newest, checked);
  // Don't keep an answer that misses a part because of a passing failure.
  if (recent.status === "fulfilled" && long.status === "fulfilled") epsHistory.set(symbol, results);
  return results;
}
