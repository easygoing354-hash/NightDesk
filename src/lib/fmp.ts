// Talks to Financial Modeling Prep (https://financialmodelingprep.com),
// NightDesk's source of price history for GP charts.
//
// This file only runs on the server. The API key is read from the
// FMP_API_KEY environment variable and is never sent to the browser.
// Free plan: 250 calls a day, so answers are cached by the GP route.

import "server-only";
import { DataError } from "./data-error";

// FMP_BASE_URL is only for testing against a stand-in server.
const BASE_URL = process.env.FMP_BASE_URL ?? "https://financialmodelingprep.com/stable";

/** One day from /historical-price-eod/full. */
export interface FmpDailyBar {
  date: string; // YYYY-MM-DD
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

/** One bar from /historical-chart/5min. Times are New York local time. */
export interface FmpIntradayBar {
  date: string; // "YYYY-MM-DD HH:MM:SS"
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

async function call<T>(path: string, params: Record<string, string>): Promise<T> {
  const key = process.env.FMP_API_KEY;
  if (!key) {
    throw new DataError(
      "Price charts are not set up yet: the FMP API key is missing.",
      503,
    );
  }

  const url = `${BASE_URL}${path}?${new URLSearchParams({ ...params, apikey: key })}`;
  let res: Response;
  try {
    res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(10_000) });
  } catch {
    throw new DataError("Could not reach the chart data provider. Try again.", 502);
  }

  if (res.status === 401 || res.status === 403) {
    throw new DataError("The FMP API key was refused.", 502);
  }
  if (res.status === 402) {
    throw new DataError("This chart is not included in the free FMP plan.", 402);
  }
  if (res.status === 429) {
    throw new DataError("The daily limit of chart requests is used up. Try tomorrow.", 429);
  }
  if (!res.ok) {
    throw new DataError(`The chart data provider answered with an error (${res.status}).`, 502);
  }
  const body = (await res.json()) as T | { "Error Message"?: string };
  if (body && typeof body === "object" && !Array.isArray(body) && "Error Message" in body) {
    throw new DataError("The chart data provider refused the request.", 502);
  }
  return body as T;
}

/** Daily prices between two dates (YYYY-MM-DD), newest first. */
export function getDailyHistory(symbol: string, from: string, to: string) {
  return call<FmpDailyBar[]>("/historical-price-eod/full", { symbol, from, to });
}

/** Five-minute bars between two dates (YYYY-MM-DD), newest first. */
export function getIntraday(symbol: string, from: string, to: string) {
  return call<FmpIntradayBar[]>("/historical-chart/5min", { symbol, from, to });
}
