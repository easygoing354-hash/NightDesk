// GET /api/exp/AAPL → the scenes of an animated explainer of the latest
// quarterly report: from SEC filings (numbers and deal notices) and Finnhub
// (analysts' estimates).

import { isTicker } from "@/lib/commands";
import { isCrypto } from "@/lib/crypto";
import { DataError, TimedCache, errorResponse } from "@/lib/data-error";
import { buildExplainer, completedDeals, type EarningsSurprise, type ExplainerData } from "@/lib/explainer";
import { acquisitionsByYear, buildFinancials } from "@/lib/financials";
import { getEarningsSurprises } from "@/lib/finnhub";
import { cikFor, getCompanyFacts, getRecentFilings } from "@/lib/sec";

// Reports come out four times a year, so answers are kept for six hours.
const cache = new TimedCache<ExplainerData>(6 * 60 * 60 * 1000, 100);

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ symbol: string }> },
) {
  const symbol = decodeURIComponent((await params).symbol).toUpperCase();
  if (!isTicker(symbol)) {
    return Response.json({ error: `${symbol} is not a valid ticker.` }, { status: 400 });
  }
  if (isCrypto(symbol)) {
    return Response.json(
      { error: `${symbol} is a cryptocurrency: it has no earnings reports to explain.` },
      { status: 404 },
    );
  }

  const hit = cache.get(symbol);
  if (hit) return Response.json(hit);

  try {
    const cik = cikFor(symbol);
    if (!cik) {
      throw new DataError(
        `No SEC filings found for ${symbol}. Funds and foreign companies may not file US reports.`,
        404,
      );
    }
    // Estimates and the deal list are extras: the explainer works without them.
    const [facts, earnings, filings] = await Promise.all([
      getCompanyFacts(cik),
      getEarningsSurprises(symbol).catch((): EarningsSurprise[] => []),
      getRecentFilings(cik).catch(() => null),
    ]);
    const fa = buildFinancials(symbol, facts, "quarterly");
    const today = new Date().toISOString().slice(0, 10);
    const deals = filings ? completedDeals(cik, filings, today) : [];
    const data = fa
      ? buildExplainer(fa, Array.isArray(earnings) ? earnings : [], deals, acquisitionsByYear(facts))
      : null;
    if (!data) {
      throw new DataError(`${symbol} has no quarterly US reports at the SEC to explain.`, 404);
    }
    cache.set(symbol, data);
    return Response.json(data);
  } catch (err) {
    return errorResponse(err, `EXP ${symbol}`);
  }
}
