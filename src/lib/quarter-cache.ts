// A company's quarterly figures from SEC filings, kept for hours and shared
// by CH (charts) and COMP (compare).

import "server-only";
import { DataError, TimedCache } from "./data-error";
import { buildQuarterSeries, type QuarterSeries } from "./financials";
import { cikFor, getCompanyFacts } from "./sec";

// Filings change a few times a year.
const cache = new TimedCache<QuarterSeries>(12 * 60 * 60 * 1000, 300);
// Companies without quarterly statements (Nebius), so their big file isn't downloaded again and again.
const none = new TimedCache<string>(12 * 60 * 60 * 1000, 300);

export async function getQuarterSeries(symbol: string): Promise<QuarterSeries> {
  const hit = cache.get(symbol);
  if (hit) return hit;
  const cik = cikFor(symbol);
  const missing = none.get(symbol);
  if (missing) throw new DataError(missing, 404);
  if (!cik) {
    throw new DataError(
      `No SEC filings found for ${symbol}. Funds and foreign companies may not file US statements.`,
      404,
    );
  }
  const built = buildQuarterSeries(await getCompanyFacts(cik));
  if (!built) {
    const message = `${symbol} files foreign annual reports with the SEC, not US quarterly statements, so NightDesk has no quarterly numbers for it.`;
    none.set(symbol, message);
    throw new DataError(message, 404);
  }
  cache.set(symbol, built);
  return built;
}
