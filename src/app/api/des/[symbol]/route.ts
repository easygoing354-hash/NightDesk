// GET /api/des/AAPL → everything the DES screen shows for one stock.

import { buildDes } from "@/lib/build-des";
import { trailing } from "@/lib/charts";
import { isTicker } from "@/lib/commands";
import { isCrypto } from "@/lib/crypto";
import type { DesData } from "@/lib/des";
import { DataError, getMetrics, getProfile, getQuote } from "@/lib/finnhub";
import type { QuarterSeries } from "@/lib/financials";
import { getQuarterSeries } from "@/lib/quarter-cache";

// Each DES costs three Finnhub calls (free plan: 60 a minute), so answers
// are kept for a short while and shared between everyone asking.
const CACHE_MS = 30_000;
const cache = new Map<string, { at: number; data: DesData }>();

/** The last four quarters' EPS (the same as COMP and CH), and whether common shareholders got a dividend. */
function filedFigures({ series }: QuarterSeries) {
  return {
    eps: trailing(series.eps).at(-1) ?? null,
    paysDividend: series.dividends.slice(-5).some((d) => d !== null && d > 0),
  };
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ symbol: string }> },
) {
  const symbol = decodeURIComponent((await params).symbol).toUpperCase();
  if (!isTicker(symbol)) {
    return Response.json({ error: `${symbol} is not a valid ticker.` }, { status: 400 });
  }

  const hit = cache.get(symbol);
  if (hit && Date.now() - hit.at < CACHE_MS) {
    return Response.json(hit.data);
  }

  try {
    const [quote, profile, metrics, quarters] = await Promise.all([
      getQuote(symbol),
      getProfile(symbol),
      getMetrics(symbol),
      isCrypto(symbol) ? null : getQuarterSeries(symbol).catch(() => null),
    ]);
    const data = buildDes(symbol, quote, profile, metrics, quarters && filedFigures(quarters));
    if (!data) {
      return Response.json({ error: `No stock found for ${symbol}.` }, { status: 404 });
    }
    cache.set(symbol, { at: Date.now(), data });
    return Response.json(data);
  } catch (err) {
    if (err instanceof DataError) {
      return Response.json({ error: err.message }, { status: err.status });
    }
    console.error("DES failed", symbol, err);
    return Response.json({ error: "Something went wrong getting the data." }, { status: 500 });
  }
}
