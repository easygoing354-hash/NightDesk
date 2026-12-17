// Talks to Coinbase's public market data (https://docs.cdp.coinbase.com/exchange),
// NightDesk's source for Bitcoin and Ethereum. No API key needed.

import "server-only";
import { DataError } from "./data-error";

// COINBASE_BASE_URL is only for testing against a stand-in server.
const BASE_URL = process.env.COINBASE_BASE_URL ?? "https://api.exchange.coinbase.com";

async function call<T>(path: string, params?: Record<string, string>): Promise<T> {
  const url = `${BASE_URL}${path}${params ? `?${new URLSearchParams(params)}` : ""}`;
  let res: Response;
  try {
    res = await fetch(url, {
      headers: { "User-Agent": "NightDesk/1.0", Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    throw new DataError("Could not reach Coinbase. Try again.", 502);
  }
  if (res.status === 429) throw new DataError("Too many crypto requests. Wait a moment.", 429);
  if (!res.ok) throw new DataError(`Coinbase answered with an error (${res.status}).`, 502);
  return (await res.json()) as T;
}

export interface CoinbaseTicker {
  price: string;
  time: string;
}

/** Last 24 hours: open (price 24 h ago), high, low, last and volume in coins. */
export interface CoinbaseStats {
  open: string;
  high: string;
  low: string;
  last: string;
  volume: string;
}

/** [time (unix seconds), low, high, open, close, volume], newest first. */
export type CoinbaseCandle = [number, number, number, number, number, number];

export function getTicker(product: string) {
  return call<CoinbaseTicker>(`/products/${product}/ticker`);
}

export function getStats(product: string) {
  return call<CoinbaseStats>(`/products/${product}/stats`);
}

/** At most 300 candles per call. Granularity in seconds: 300 = 5 min, 86400 = 1 day. */
export function getCandles(product: string, granularity: number, start?: Date, end?: Date) {
  const params: Record<string, string> = { granularity: String(granularity) };
  if (start && end) {
    params.start = start.toISOString();
    params.end = end.toISOString();
  }
  return call<CoinbaseCandle[]>(`/products/${product}/candles`, params);
}

/** Daily candles for the last `days` days, fetched 300 days at a time. */
export async function getDailyCandles(product: string, days: number): Promise<CoinbaseCandle[]> {
  const now = Date.now();
  const chunks: Promise<CoinbaseCandle[]>[] = [];
  for (let back = 0; back < days; back += 300) {
    const end = new Date(now - back * 86_400_000);
    const start = new Date(now - Math.min(back + 300, days) * 86_400_000);
    chunks.push(getCandles(product, 86_400, start, end));
  }
  const all = (await Promise.all(chunks)).flat();
  const byTime = new Map(all.map((c) => [c[0], c]));
  return [...byTime.values()];
}
