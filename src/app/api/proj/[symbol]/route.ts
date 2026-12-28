// GET /api/proj/ADBE → what the PROJ projection starts from: the last twelve
// months of revenue (SEC filings) and adjusted (non-GAAP) earnings (Finnhub's
// EPS × shares; SEC net income when it has none), and today's price, market
// cap, shares outstanding and logo (Finnhub).

import { isTicker } from "@/lib/commands";
import { isCrypto } from "@/lib/crypto";
import { DataError, TimedCache, errorResponse } from "@/lib/data-error";
import { trailingTwelveMonths, type TrailingTwelveMonths } from "@/lib/financials";
import { getEarningsSurprises, getProfile, getQuote } from "@/lib/finnhub";
import { newYorkClock } from "@/lib/market";
import { adjustedEps, type ProjectionBase } from "@/lib/projection";
import { cikFor, getCompanyFacts } from "@/lib/sec";

// Filings change a few times a year: kept for hours. Prices: a minute.
const filings = new TimedCache<{ name: string; ttm: TrailingTwelveMonths }>(12 * 60 * 60 * 1000, 200);
const answers = new TimedCache<ProjectionBase>(60_000, 200);

export async function GET(_request: Request, { params }: { params: Promise<{ symbol: string }> }) {
  const symbol = decodeURIComponent((await params).symbol).toUpperCase();
  if (!isTicker(symbol)) {
    return Response.json({ error: `${symbol} is not a valid ticker.` }, { status: 400 });
  }
  if (isCrypto(symbol)) {
    return Response.json(
      { error: `${symbol} is a cryptocurrency: it has no earnings to project.` },
      { status: 404 },
    );
  }
  const hit = answers.get(symbol);
  if (hit) return Response.json(hit);

  try {
    const [reported, quote, profile, quarters] = await Promise.all([
      reportedNumbers(symbol),
      getQuote(symbol),
      getProfile(symbol),
      getEarningsSurprises(symbol),
    ]);
    const price = quote.c || quote.pc;
    if (!price) throw new DataError(`No price found for ${symbol}.`, 404);

    const shares = profile.shareOutstanding ? profile.shareOutstanding * 1e6 : null;
    const eps = Array.isArray(quarters) ? adjustedEps(quarters, new Date()) : null;
    const adjusted = eps !== null && shares !== null ? eps * shares : null;
    const data: ProjectionBase = {
      symbol,
      name: profile.name || reported.name,
      logo: profile.logo || null,
      price,
      marketCap: profile.marketCapitalization ? profile.marketCapitalization * 1e6 : shares ? shares * price : null,
      shares,
      revenue: reported.ttm.revenue,
      netIncome: adjusted ?? reported.ttm.netIncome,
      earnings: adjusted === null ? "gaap" : "adjusted",
      through: reported.ttm.through,
      firstYear: Number(newYorkClock(new Date()).day.slice(0, 4)),
    };
    answers.set(symbol, data);
    return Response.json(data);
  } catch (err) {
    return errorResponse(err, `PROJ ${symbol}`);
  }
}

async function reportedNumbers(symbol: string) {
  const hit = filings.get(symbol);
  if (hit) return hit;
  const cik = cikFor(symbol);
  if (!cik) {
    throw new DataError(
      `No SEC filings found for ${symbol}. Funds and foreign companies may not file US statements.`,
      404,
    );
  }
  const facts = await getCompanyFacts(cik);
  const ttm = trailingTwelveMonths(facts);
  if (!ttm) throw new DataError(`${symbol} has no revenue or net income at the SEC.`, 404);
  const value = { name: facts.entityName, ttm };
  filings.set(symbol, value);
  return value;
}
