// GET /api/proj/ADBE → what the PROJ projection starts from: this calendar year's
// revenue and non-GAAP earnings (reported quarters from SEC filings and Finnhub,
// plus analysts' average estimates from Finnhub for the quarters still to come),
// diluted shares (SEC), and today's price, market cap and logo (Finnhub).

import { isTicker } from "@/lib/commands";
import { isCrypto } from "@/lib/crypto";
import { DataError, TimedCache, errorResponse } from "@/lib/data-error";
import { trailingTwelveMonths, type TrailingTwelveMonths } from "@/lib/financials";
import { getEarningsCalendar, getEarningsSurprises, getProfile, getQuote } from "@/lib/finnhub";
import { fullYear, trailingEps, yearCovered, type ProjectionBase } from "@/lib/projection";
import { cikFor, getCompanyFacts } from "@/lib/sec";

// Filings change a few times a year: kept for hours. Prices: a minute.
const filings = new TimedCache<{ name: string; ttm: TrailingTwelveMonths }>(12 * 60 * 60 * 1000, 200);
// Reported and estimated EPS change a few times a quarter: kept for an hour.
const earnings = new TimedCache<Awaited<ReturnType<typeof fetchEarnings>>>(60 * 60 * 1000, 200);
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
    const [reported, quote, profile, eps] = await Promise.all([
      reportedNumbers(symbol),
      getQuote(symbol),
      getProfile(symbol),
      earningsNumbers(symbol),
    ]);
    const price = quote.c || quote.pc;
    if (!price) throw new DataError(`No price found for ${symbol}.`, 404);

    const { ttm } = reported;
    const now = new Date();
    const outstanding = profile.shareOutstanding ? profile.shareOutstanding * 1e6 : null;
    // Diluted shares count stock awards and convertibles, as the companies' own EPS does. A figure far
    // from the shares outstanding is out of date (a stock split) or covers one share class only.
    const near = ttm.dilutedShares && outstanding ? ttm.dilutedShares / outstanding : 0;
    const diluted = near > 0.8 && near < 1.25;
    const shares = diluted ? ttm.dilutedShares : outstanding;

    const year = shares ? fullYear(eps.quarters, eps.forecasts, ttm.quarters, now) : null;
    const trailing = shares ? trailingEps(eps.quarters, now) : null;
    const nonGaap = year?.eps ?? trailing;
    const data: ProjectionBase = {
      symbol,
      name: profile.name || reported.name,
      logo: profile.logo || null,
      price,
      marketCap: profile.marketCapitalization
        ? profile.marketCapitalization * 1e6
        : outstanding
          ? outstanding * price
          : null,
      shares,
      sharesAre: diluted ? "diluted" : "outstanding",
      revenue: year?.revenue ?? ttm.revenue,
      netIncome: nonGaap !== null && shares ? nonGaap * shares : ttm.netIncome,
      earnings: nonGaap === null ? "gaap" : "nongaap",
      covers: year
        ? { kind: "year", reported: year.reported, estimated: year.estimated }
        : { kind: "trailing", through: ttm.through },
      firstYear: year?.year ?? yearCovered(ttm.end),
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

async function earningsNumbers(symbol: string) {
  const hit = earnings.get(symbol);
  if (hit) return hit;
  const value = await fetchEarnings(symbol);
  earnings.set(symbol, value);
  return value;
}

/** Reported quarters, and the calendar from the newest reports to a year ahead. */
async function fetchEarnings(symbol: string) {
  const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
  const [quarters, calendar] = await Promise.all([
    getEarningsSurprises(symbol),
    getEarningsCalendar(symbol, day(-30), day(400)),
  ]);
  return {
    quarters: Array.isArray(quarters) ? quarters : [],
    forecasts: calendar.earningsCalendar ?? [],
  };
}
