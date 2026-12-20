// Server-side data for MKT: live quotes and movers from Finnhub, and the VIX.

import "server-only";
import { unstable_cache } from "next/cache";
import { DataError, TimedCache } from "./data-error";
import { getQuote } from "./finnhub";
import { getFmpQuote } from "./fmp";
import {
  MOVER_REFRESH_MS,
  moverGroups,
  moverSlot,
  pickMovers,
  vixFromCboe,
  vixFromFmp,
  type MarketQuote,
  type Movers,
  type VixQuote,
} from "./mkt";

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

// ---- Gainers and losers ------------------------------------------------
//
// Picked from MOVER_NAMES (about 80 well-known companies), one Finnhub quote
// each. Finnhub's free plan allows 60 calls a minute, so they're fetched in
// groups of 20, each group kept 5 minutes in a cache shared by every server
// and every viewer, and the groups take turns: one group every 75 seconds.

const GROUPS = moverGroups();

// Right after a restart nothing is cached yet: at most this many groups are
// fetched fresh in any minute (on this server), the rest load on later visits.
// One group (20 calls) a minute leaves room for MKT's own 21 quotes a minute.
const MAX_GROUPS_PER_MINUTE = 1;
const groupFetches: number[] = [];

async function fetchGroup(group: number): Promise<MarketQuote[]> {
  const now = Date.now();
  while (groupFetches.length && now - groupFetches[0] > 60_000) groupFetches.shift();
  if (groupFetches.length >= MAX_GROUPS_PER_MINUTE) {
    // Thrown errors aren't cached, so this group is simply tried again later.
    throw new DataError("Movers are still loading. Try again in a minute.", 503);
  }
  groupFetches.push(now);
  // Five at a time: Finnhub also allows only 30 calls a second.
  const quotes: MarketQuote[] = [];
  for (let i = 0; i < GROUPS[group].length; i += 5) {
    quotes.push(...(await quotesFor(GROUPS[group].slice(i, i + 5)).catch(() => [])));
  }
  if (quotes.filter((q) => q.price !== null).length < GROUPS[group].length / 2) {
    // Mostly failed (e.g. "too many requests"): don't keep it for 5 minutes.
    throw new DataError("Finnhub is busy. Try again in a minute.", 503);
  }
  return quotes;
}

// The slot is part of the cache key, so each group refreshes when its slot
// changes. Kept a little longer than a slot so an entry never ends early.
const cachedGroup = unstable_cache(
  // The slot isn't used inside, only as part of the cache key.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  async (group: number, slot: number) => fetchGroup(group),
  ["mkt-movers-v1"],
  { revalidate: (MOVER_REFRESH_MS * 2) / 1000 },
);

// The last answer for each group on this server, used while a group reloads.
const lastGroup = new Map<number, MarketQuote[]>();

/** Today's 10 biggest gainers and losers among MOVER_NAMES. */
export async function getMovers(now = Date.now()): Promise<Movers> {
  const quotes: MarketQuote[] = [];
  let loading = 0;
  let firstError: unknown = null;
  // One group after another, so a cold start never sends all 80 calls at once.
  for (let g = 0; g < GROUPS.length; g++) {
    try {
      const group = await cachedGroup(g, moverSlot(g, GROUPS.length, now));
      lastGroup.set(g, group);
      quotes.push(...group);
    } catch (err) {
      firstError ??= err;
      const old = lastGroup.get(g);
      if (old) quotes.push(...old);
      else loading += GROUPS[g].length;
    }
  }
  if (quotes.length === 0) throw firstError;
  return { ...pickMovers(quotes), companies: quotes.length, loading };
}

// ---- VIX ----------------------------------------------------------------
//
// Finnhub's free plan has no index values. Tried in this order:
//   1. FMP's ^VIX quote (kept 15 minutes: FMP allows 250 calls a day).
//   2. Cboe's free delayed VIX quote (no key).
//   3. The VIXY ETF from Finnhub, which follows VIX futures, not the VIX itself.
// A source that refuses (e.g. not in FMP's free plan) is skipped for 6 hours.

const VIX_MS = 15 * 60_000;
const SKIP_MS = 6 * 60 * 60_000;
// CBOE_BASE_URL is only for testing against a stand-in server.
const CBOE_URL = `${process.env.CBOE_BASE_URL ?? "https://cdn.cboe.com"}/api/global/delayed_quotes/quotes/_VIX.json`;
let vixCache: { at: number; value: VixQuote } | null = null;
const skipUntil = { fmp: 0, cboe: 0 };
export const vixTried: string[] = []; // TEMPORARY DEBUG

async function vixFromCboeSite(): Promise<VixQuote | null> {
  const res = await fetch(CBOE_URL, {
    headers: { Accept: "application/json", "User-Agent": "NightDesk/1.0 (personal research tool)" },
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new DataError(`Cboe answered ${res.status}`, 502);
  return vixFromCboe(await res.json());
}

/** The VIX level and today's change, from the first source that works. */
export async function getVix(now = Date.now()): Promise<VixQuote> {
  if (vixCache && now - vixCache.at < VIX_MS) return vixCache.value;
  const sources = [
    ["fmp", async () => vixFromFmp(await getFmpQuote("^VIX"))],
    ["cboe", vixFromCboeSite],
  ] as const;
  for (const [name, get] of sources) {
    if (now < skipUntil[name]) continue;
    try {
      const value = await get();
      if (value) {
        vixCache = { at: now, value };
        return value;
      }
      console.warn(`VIX from ${name}: no usable quote`);
      vixTried.push(`${name}: no usable quote`);
      skipUntil[name] = now + SKIP_MS;
    } catch (err) {
      console.warn(`VIX from ${name} failed:`, err instanceof Error ? err.message : err);
      vixTried.push(`${name}: ${err instanceof Error ? err.message : String(err)}`);
      // A daily-limit or network hiccup is retried sooner than a refusal.
      const status = err instanceof DataError ? err.status : 0;
      skipUntil[name] = now + (status === 429 || status === 502 ? VIX_MS : SKIP_MS);
    }
  }
  // Last resort: VIXY, kept a minute like the other ETFs.
  const [vixy] = await quotesFor([{ symbol: "VIXY", name: "VIX futures ETF" }]);
  if (vixy.price === null) throw new DataError("No VIX data right now.", 502);
  return { level: vixy.price, change: vixy.change, changePercent: vixy.changePercent, source: "vixy" };
}
