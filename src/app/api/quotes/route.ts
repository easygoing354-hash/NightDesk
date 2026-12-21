// GET /api/quotes?symbols=AAPL,MSFT → live prices for the watchlist.

import { isTicker } from "@/lib/commands";
import { isCrypto } from "@/lib/crypto";
import { getCryptoData } from "@/lib/crypto-server";
import { TimedCache, errorResponse } from "@/lib/data-error";
import { getQuote } from "@/lib/finnhub";
import { MAX_WATCHLIST, type WatchQuote } from "@/lib/watchlist";

// One Finnhub call per ticker (free plan: 60 a minute), shared between viewers.
// A long watchlist is refreshed in turns: each request fetches at most
// PER_REQUEST of the oldest prices and answers the rest from memory, so 140
// tickers are all updated about every 3–4 minutes (the screen asks every minute).
const PER_REQUEST = 40;
const FRESH_MS = 60_000;
const known = new Map<string, { at: number; quote: WatchQuote }>();
// Errors (e.g. no key) are kept only briefly.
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
    const now = Date.now();
    const due = symbols
      .filter((sym) => !cache.get(sym) && now - (known.get(sym)?.at ?? 0) > FRESH_MS)
      .sort((a, b) => (known.get(a)?.at ?? 0) - (known.get(b)?.at ?? 0))
      .slice(0, PER_REQUEST);
    // 20 at a time, a second apart: Finnhub also allows only 30 calls a second.
    const fetched = new Map<string, WatchQuote>();
    for (let i = 0; i < due.length; i += 20) {
      if (i > 0) await new Promise((r) => setTimeout(r, 1000));
      const batch = await Promise.all(due.slice(i, i + 20).map(quoteFor));
      batch.forEach((q) => fetched.set(q.symbol, q));
    }
    for (const [sym, quote] of fetched) if (!quote.error) known.set(sym, { at: now, quote });
    // Not fetched this time: the last price we have; a ticker not fetched yet is
    // left out, and the screen shows "…" for it until its turn.
    const quotes = symbols
      .map((sym) => fetched.get(sym) ?? known.get(sym)?.quote ?? cache.get(sym))
      .filter((q): q is WatchQuote => q !== undefined);
    // If every one fetched failed and nothing is known (e.g. no key), say why.
    const failures = [...fetched.values()];
    if (failures.length > 0 && failures.every((q) => q.error) && quotes.every((q) => q.error)) {
      return Response.json({ error: failures[0].error }, { status: 502 });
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
