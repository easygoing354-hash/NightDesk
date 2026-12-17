// Talks to Finnhub (https://finnhub.io), NightDesk's market-data provider.
//
// This file only runs on the server. The API key is read from the
// FINNHUB_API_KEY environment variable and is never sent to the browser.

import "server-only";

// FINNHUB_BASE_URL is only for testing against a stand-in server.
const BASE_URL = process.env.FINNHUB_BASE_URL ?? "https://finnhub.io/api/v1";

/** A problem getting data, with a message that is safe to show on screen. */
export class DataError extends Error {
  constructor(
    message: string,
    /** HTTP status NightDesk's own API should answer with. */
    readonly status: number,
  ) {
    super(message);
    this.name = "DataError";
  }
}

/** Raw /quote answer. Field names are Finnhub's. */
export interface FinnhubQuote {
  c: number; // current price
  d: number | null; // change
  dp: number | null; // percent change
  h: number; // day high
  l: number; // day low
  o: number; // open
  pc: number; // previous close
  t: number; // time, unix seconds
}

/** Raw /stock/profile2 answer. Empty object when the ticker is unknown. */
export interface FinnhubProfile {
  name?: string;
  ticker?: string;
  exchange?: string;
  finnhubIndustry?: string;
  country?: string;
  currency?: string;
  ipo?: string;
  logo?: string;
  weburl?: string;
  marketCapitalization?: number; // in millions
  shareOutstanding?: number; // in millions
}

/** Raw /stock/metric?metric=all answer (only the fields NightDesk uses). */
export interface FinnhubMetrics {
  metric?: {
    "52WeekHigh"?: number;
    "52WeekLow"?: number;
    peTTM?: number;
    peBasicExclExtraTTM?: number;
    beta?: number;
    dividendYieldIndicatedAnnual?: number;
    "10DayAverageTradingVolume"?: number; // in millions of shares
  };
}

async function call<T>(path: string, params: Record<string, string>): Promise<T> {
  const key = process.env.FINNHUB_API_KEY;
  if (!key) {
    throw new DataError(
      "Live data is not set up yet: the Finnhub API key is missing.",
      503,
    );
  }

  const url = `${BASE_URL}${path}?${new URLSearchParams(params)}`;
  let res: Response;
  try {
    res = await fetch(url, {
      headers: { "X-Finnhub-Token": key },
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    throw new DataError("Could not reach the data provider. Try again.", 502);
  }

  if (res.status === 401 || res.status === 403) {
    throw new DataError("The Finnhub API key was refused.", 502);
  }
  if (res.status === 429) {
    throw new DataError("Too many requests this minute. Wait a moment.", 429);
  }
  if (!res.ok) {
    throw new DataError(`The data provider answered with an error (${res.status}).`, 502);
  }
  return (await res.json()) as T;
}

export function getQuote(symbol: string) {
  return call<FinnhubQuote>("/quote", { symbol });
}

export function getProfile(symbol: string) {
  return call<FinnhubProfile>("/stock/profile2", { symbol });
}

export function getMetrics(symbol: string) {
  return call<FinnhubMetrics>("/stock/metric", { symbol, metric: "all" });
}
