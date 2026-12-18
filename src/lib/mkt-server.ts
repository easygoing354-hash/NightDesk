// Server-side data for MKT: live quotes from Finnhub, movers from FMP.

import "server-only";
import { DataError, TimedCache } from "./data-error";
import { getQuote } from "./finnhub";
import { getBiggestMovers } from "./fmp";
import { BIG_NAMES, fromFmpMovers, pickMovers, type MarketQuote, type Movers } from "./mkt";

// One Finnhub call per ticker (free plan: 60 a minute), shared by every viewer.
const quoteCache = new TimedCache<MarketQuote>(60_000);

/** Today's move for each ticker. A ticker that fails comes back with nulls. */
export async function quotesFor(list: { symbol: string; name: string }[]): Promise<MarketQuote[]> {
  const results = await Promise.allSettled(list.map(quoteFor));
  const quotes = results.map((r, i) =>
    r.status === "fulfilled"
      ? r.value
      : { ...list[i], price: null, change: null, changePercent: null },
  );
  // If every one failed (e.g. no key), say why instead of showing dashes.
  const firstError = results.find((r) => r.status === "rejected");
  if (quotes.every((q) => q.price === null) && firstError?.status === "rejected") {
    throw firstError.reason;
  }
  return quotes;
}

async function quoteFor({ symbol, name }: { symbol: string; name: string }): Promise<MarketQuote> {
  const hit = quoteCache.get(symbol);
  if (hit) return hit;
  const q = await getQuote(symbol);
  const quote: MarketQuote = {
    symbol,
    name,
    price: q.c || null,
    change: q.c ? q.d : null,
    changePercent: q.c ? q.dp : null,
  };
  quoteCache.set(symbol, quote);
  return quote;
}

// FMP allows 250 calls a day: movers are kept 15 minutes. If FMP's free plan
// doesn't include them, don't ask again for 6 hours.
const MOVERS_MS = 15 * 60_000;
const FMP_RETRY_MS = 6 * 60 * 60_000;
let fmpMovers: { at: number; value: Movers } | null = null;
let fmpUnavailableAt = 0;
let bigNameMovers: { at: number; value: Movers } | null = null;

/** Today's biggest gainers and losers: whole market if FMP allows it, else among big names. */
export async function getMovers(now = Date.now()): Promise<Movers> {
  if (fmpMovers && now - fmpMovers.at < MOVERS_MS) return fmpMovers.value;

  if (now - fmpUnavailableAt > FMP_RETRY_MS) {
    try {
      const [up, down] = await Promise.all([getBiggestMovers("up"), getBiggestMovers("down")]);
      const value: Movers = {
        source: "market",
        gainers: fromFmpMovers(up, "up"),
        losers: fromFmpMovers(down, "down"),
      };
      if (value.gainers.length + value.losers.length > 0) {
        fmpMovers = { at: now, value };
        return value;
      }
    } catch (err) {
      // 402 = not in the free plan; anything else may be passing, so retry sooner.
      const status = err instanceof DataError ? err.status : 0;
      fmpUnavailableAt = status === 402 || status === 503 ? now : now - FMP_RETRY_MS + MOVERS_MS;
    }
  }

  if (bigNameMovers && now - bigNameMovers.at < 5 * 60_000) return bigNameMovers.value;
  const value: Movers = { source: "big-names", ...pickMovers(await quotesFor(BIG_NAMES)) };
  bigNameMovers = { at: now, value };
  return value;
}
