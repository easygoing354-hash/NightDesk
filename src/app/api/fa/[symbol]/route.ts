// GET /api/fa/AAPL → five years of income statement, balance sheet and cash flow from SEC filings.
// GET /api/fa/AAPL?period=quarterly → the last eight quarters instead.

import { isTicker } from "@/lib/commands";
import { isCrypto } from "@/lib/crypto";
import { DataError, TimedCache, errorResponse } from "@/lib/data-error";
import { buildStatements, type Period, type StatementsData } from "@/lib/financials";
import { cikFor, getCompanyFacts } from "@/lib/sec";

// Annual reports change a few times a year at most, so keep answers for hours.
const cache = new TimedCache<StatementsData>(12 * 60 * 60 * 1000, 200);

export async function GET(
  request: Request,
  { params }: { params: Promise<{ symbol: string }> },
) {
  const symbol = decodeURIComponent((await params).symbol).toUpperCase();
  if (!isTicker(symbol)) {
    return Response.json({ error: `${symbol} is not a valid ticker.` }, { status: 400 });
  }

  if (isCrypto(symbol)) {
    return Response.json(
      { error: `${symbol} is a cryptocurrency: it has no company financial statements.` },
      { status: 404 },
    );
  }

  const period: Period =
    new URL(request.url).searchParams.get("period") === "quarterly" ? "quarterly" : "annual";
  const cacheKey = `${symbol}:${period}`;
  const hit = cache.get(cacheKey);
  if (hit) return Response.json(hit);

  try {
    const cik = cikFor(symbol);
    if (!cik) {
      throw new DataError(
        `No SEC filings found for ${symbol}. Funds and foreign companies may not file US statements.`,
        404,
      );
    }
    const data = buildStatements(symbol, await getCompanyFacts(cik), period);
    if (!data) {
      throw new DataError(`${symbol} has no ${period} US financial statements at the SEC.`, 404);
    }
    cache.set(cacheKey, data);
    return Response.json(data);
  } catch (err) {
    return errorResponse(err, `FA ${symbol}`);
  }
}
