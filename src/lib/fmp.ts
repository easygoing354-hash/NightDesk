// Talks to Financial Modeling Prep (https://financialmodelingprep.com),
// NightDesk's source of daily price history for the 1M, 1Y and 5Y charts,
// and of MKT's biggest gainers and losers.
//
// This file only runs on the server. The API key is read from the
// FMP_API_KEY environment variable and is never sent to the browser.
// Free plan: 250 calls a day, so answers are cached by the GP route.

import "server-only";
import { DataError } from "./data-error";
import type { FmpMover } from "./mkt";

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

async function call<T>(path: string, params: Record<string, string>): Promise<T> {
  const key = process.env.FMP_API_KEY;
  if (!key) {
    throw new DataError(
      "This screen is not set up yet: the FMP API key is missing.",
      503,
    );
  }

  const url = `${BASE_URL}${path}?${new URLSearchParams({ ...params, apikey: key })}`;
  let res: Response;
  try {
    res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(10_000) });
  } catch {
    throw new DataError("Could not reach the data provider (FMP). Try again.", 502);
  }

  if (res.status === 401 || res.status === 403) {
    throw new DataError("The FMP API key was refused.", 502);
  }
  if (res.status === 402) {
    throw new DataError("This data is not included in the free FMP plan.", 402);
  }
  if (res.status === 429) {
    throw new DataError("The daily limit of FMP requests (250) is used up. Try tomorrow.", 429);
  }
  if (!res.ok) {
    throw new DataError(`The data provider (FMP) answered with an error (${res.status}).`, 502);
  }
  const body = (await res.json()) as T | { "Error Message"?: string };
  if (body && typeof body === "object" && !Array.isArray(body) && "Error Message" in body) {
    throw new DataError("The data provider (FMP) refused the request.", 502);
  }
  return body as T;
}

/** Daily prices between two dates (YYYY-MM-DD), newest first. */
export function getDailyHistory(symbol: string, from: string, to: string) {
  return call<FmpDailyBar[]>("/historical-price-eod/full", { symbol, from, to });
}

/** Today's biggest gainers ("up") or losers ("down") across US stocks. */
export function getBiggestMovers(direction: "up" | "down") {
  return call<FmpMover[]>(direction === "up" ? "/biggest-gainers" : "/biggest-losers", {});
}
