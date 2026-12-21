// Server only: a stock's EPS against analysts' estimates, one source for every
// screen (the stock page's EPS chart and EXP's "beat" slide), so they agree.

import { getEarningsHistory, hasAlphaVantageKey } from "./alphavantage";
import { TimedCache } from "./data-error";
import { getEarningsSurprises } from "./finnhub";
import { buildEpsHistory, buildEpsResults, type EpsResult } from "./stock";

// Alpha Vantage's free plan allows 25 calls a day: keep each stock's history a day.
const epsHistory = new TimedCache<EpsResult[]>(24 * 60 * 60 * 1000, 300);

/**
 * Four years of EPS against estimates from Alpha Vantage when its key is set;
 * otherwise, or when its daily limit is used up, Finnhub's last four quarters.
 */
export async function getEps(symbol: string): Promise<EpsResult[]> {
  const hit = epsHistory.get(symbol);
  if (hit) return hit;
  if (hasAlphaVantageKey()) {
    try {
      const history = buildEpsHistory(await getEarningsHistory(symbol));
      if (history.length > 0) {
        epsHistory.set(symbol, history);
        return history;
      }
    } catch (err) {
      console.warn("Alpha Vantage EPS failed, using Finnhub", symbol, err instanceof Error ? err.message : err);
    }
  }
  const recent = await getEarningsSurprises(symbol);
  return buildEpsResults(Array.isArray(recent) ? recent : []);
}
