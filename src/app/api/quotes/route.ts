// GET /api/quotes?symbols=AAPL,MSFT → live prices for the watchlist.

import { isTicker } from "@/lib/commands";
import { isCrypto } from "@/lib/crypto";
import { getCryptoData } from "@/lib/crypto-server";
import { TimedCache, errorResponse } from "@/lib/data-error";
import { getQuote } from "@/lib/finnhub";
import { MAX_WATCHLIST, type WatchQuote } from "@/lib/watchlist";

// One Finnhub call per ticker (free plan: 60 a minute), shared between viewers.
const cache = new TimedCache<WatchQuote>(30_000);

export async function GET(request: Request) {
  const symbols = [
    ...new Set(
      (new URL(request.url).searchParams.get("symbols") ?? "")
        .toUpperCase()
        .split(",")
        .map((s) => s.trim())
        .filter(isTicker),
    ),
  ].slice(0, MAX_WATCHLIST);

  if (symbols.length === 0) return Response.json({ quotes: [] });

  try {
    const quotes = await Promise.all(symbols.map(quoteFor));
    // If every single one failed for the same reason (e.g. no key), say why.
    if (quotes.every((q) => q.error) && quotes[0].error) {
      return Response.json({ error: quotes[0].error }, { status: 502 });
    }
    return Response.json({ quotes });
  } catch (err) {
    return errorResponse(err, "quotes");
  }
}

async function quoteFor(symbol: string): Promise<WatchQuote> {
  const hit = cache.get(symbol);
  if (hit) return hit;
  if (isCrypto(symbol)) {
    try {
      const c = await getCryptoData(symbol);
      return {
        symbol,
        price: c.price,
        change: c.change,
        changePercent: c.changePercent,
        high: c.high24h,
        low: c.low24h,
        previousClose: c.open24h,
      };
    } catch (err) {
      return { ...empty(symbol), error: err instanceof Error ? err.message : "Failed" };
    }
  }
  try {
    const q = await getQuote(symbol);
    const known = q.c > 0 || q.pc > 0;
    const quote: WatchQuote = known
      ? {
          symbol,
          price: q.c || null,
          change: q.d,
          changePercent: q.dp,
          high: q.h || null,
          low: q.l || null,
          previousClose: q.pc || null,
        }
      : { ...empty(symbol), error: "Not found" };
    cache.set(symbol, quote);
    return quote;
  } catch (err) {
    return { ...empty(symbol), error: err instanceof Error ? err.message : "Failed" };
  }
}

function empty(symbol: string): WatchQuote {
  return { symbol, price: null, change: null, changePercent: null, high: null, low: null, previousClose: null };
}
