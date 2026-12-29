// Server only: a stock's EPS against analysts' estimates, one source for every
// screen (the stock page's EPS chart and EXP's "beat" slide), so they agree.

import { getEarningsHistory, hasAlphaVantageKey } from "./alphavantage";
import { TimedCache } from "./data-error";
import { correctEps } from "./eps-corrections";
import { getEarningsSurprises } from "./finnhub";
import { getQuarterSeries } from "./quarter-cache";
import { buildEpsHistory, buildEpsResults, withRecentEps, type EpsResult } from "./stock";

// Alpha Vantage's own answers are kept a day (alphavantage.ts); an hour here, so new results show the same day.
const epsHistory = new TimedCache<EpsResult[]>(60 * 60 * 1000, 300);

/**
 * Four years of EPS against estimates from Alpha Vantage when its key is set, the last
 * four quarters checked against Finnhub (see withRecentEps);
 * otherwise, or when its daily limit is used up, Finnhub's last four quarters.
 */
export async function getEps(symbol: string): Promise<EpsResult[]> {
  const hit = epsHistory.get(symbol);
  if (hit) return hit;
  if (hasAlphaVantageKey()) {
    try {
      const [long, recent, quarters] = await Promise.all([
        getEarningsHistory(symbol),
        getEarningsSurprises(symbol).catch(() => null),
        getQuarterSeries(symbol).catch(() => null),
      ]);
      const gaap = quarters ? quarters.ends.map((end, i) => ({ end, eps: quarters.series.eps[i] })) : [];
      const history = correctEps(symbol, withRecentEps(buildEpsHistory(long), Array.isArray(recent) ? recent : [], gaap));
      if (history.length > 0) {
        // Without Finnhub's check, try again next time rather than keep it an hour.
        if (recent) epsHistory.set(symbol, history);
        return history;
      }
    } catch (err) {
      console.warn("Alpha Vantage EPS failed, using Finnhub", symbol, err instanceof Error ? err.message : err);
    }
  }
  const recent = await getEarningsSurprises(symbol);
  return buildEpsResults(Array.isArray(recent) ? recent : []);
}
