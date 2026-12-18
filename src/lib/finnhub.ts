// Talks to Finnhub (https://finnhub.io), NightDesk's market-data provider.
//
// This file only runs on the server. The API key is read from the
// FINNHUB_API_KEY environment variable and is never sent to the browser.

import "server-only";
import type { EarningsSurprise } from "./explainer";
import { DataError } from "./data-error";

export { DataError };

// FINNHUB_BASE_URL is only for testing against a stand-in server.
const BASE_URL = process.env.FINNHUB_BASE_URL ?? "https://finnhub.io/api/v1";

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
    epsTTM?: number;
    epsExclExtraItemsTTM?: number;
    dividendPerShareAnnual?: number;
    payoutRatioTTM?: number;
  };
}

// How long to wait before asking again after "too many requests"; FINNHUB_RETRY_MS is for tests.
const RETRY_MS = Number(process.env.FINNHUB_RETRY_MS ?? 1500);

async function call<T>(path: string, params: Record<string, string>): Promise<T> {
  const key = process.env.FINNHUB_API_KEY;
  if (!key) {
    throw new DataError(
      "Live data is not set up yet: the Finnhub API key is missing.",
      503,
    );
  }

  const url = `${BASE_URL}${path}?${new URLSearchParams(params)}`;
  const get = async () => {
    try {
      return await fetch(url, {
        headers: { "X-Finnhub-Token": key },
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      });
    } catch {
      throw new DataError("Could not reach the data provider. Try again.", 502);
    }
  };

  let res = await get();
  // The free plan allows 60 calls a minute: after a burst, wait a moment and ask once more.
  if (res.status === 429) {
    await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
    res = await get();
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

/** One headline from /company-news. */
export interface FinnhubNewsItem {
  category?: string;
  datetime: number; // unix seconds
  headline: string;
  id: number;
  image?: string;
  related?: string;
  source?: string;
  summary?: string;
  url: string;
}

/** Company news between two dates (YYYY-MM-DD). */
export function getCompanyNews(symbol: string, from: string, to: string) {
  return call<FinnhubNewsItem[]>("/company-news", { symbol, from, to });
}

/** Raw /search answer, used for ticker suggestions. */
export interface FinnhubSearch {
  count: number;
  result: { description: string; displaySymbol: string; symbol: string; type: string }[];
}

export function searchSymbols(q: string) {
  return call<FinnhubSearch>("/search", { q, exchange: "US" });
}

/** General market news by category ("general", "crypto", ...). */
export function getMarketNews(category: string) {
  return call<FinnhubNewsItem[]>("/news", { category });
}

/** Earnings per share, reported vs analysts' average estimate, for recent quarters. */
export function getEarningsSurprises(symbol: string) {
  return call<EarningsSurprise[]>("/stock/earnings", { symbol });
}

/** One insider trade from /stock/insider-transactions (Form 4 filings). */
export interface FinnhubInsiderTrade {
  name: string;
  /** Shares held after the trade. */
  share?: number;
  /** Shares bought (+) or sold (−). */
  change: number;
  filingDate?: string;
  transactionDate: string;
  /** SEC code: P = open-market buy, S = open-market sale, others are awards, gifts, ... */
  transactionCode: string;
  transactionPrice?: number;
}

/** Insider trades filed since a date (YYYY-MM-DD). */
export function getInsiderTransactions(symbol: string, from: string) {
  return call<{ data?: FinnhubInsiderTrade[] }>("/stock/insider-transactions", { symbol, from });
}

/** One row of /calendar/earnings: a company's earnings day, with results once out. */
export interface FinnhubEarningsDay {
  symbol: string;
  /** "YYYY-MM-DD". */
  date: string;
  /** "bmo" before the open, "amc" after the close, "dmh" during the day, or "". */
  hour?: string;
  quarter?: number;
  year?: number;
  epsActual?: number | null;
  epsEstimate?: number | null;
  revenueActual?: number | null;
  revenueEstimate?: number | null;
}

/** A stock's earnings days between two dates (YYYY-MM-DD). */
export function getEarningsCalendar(symbol: string, from: string, to: string) {
  return call<{ earningsCalendar?: FinnhubEarningsDay[] }>("/calendar/earnings", { symbol, from, to });
}
