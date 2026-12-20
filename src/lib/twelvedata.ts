// Talks to Twelve Data (https://twelvedata.com), NightDesk's source of
// today's five-minute prices for the 1D chart (FMP's free plan has none),
// and of daily prices for stocks FMP's free plan leaves out.
//
// This file only runs on the server. The API key is read from the
// TWELVEDATA_API_KEY environment variable and is never sent to the browser.
// Free plan: 800 calls a day, 8 a minute, so the price-chart route caches answers.

import "server-only";
import { DataError } from "./data-error";

// TWELVEDATA_BASE_URL is only for testing against a stand-in server.
const BASE_URL = process.env.TWELVEDATA_BASE_URL ?? "https://api.twelvedata.com";

/** Raw /time_series answer. Numbers come as text; times are New York time. */
interface TimeSeries {
  status: "ok" | "error";
  code?: number;
  message?: string;
  values?: {
    datetime: string; // "YYYY-MM-DD HH:MM:SS"
    open: string;
    high: string;
    low: string;
    close: string;
    volume?: string;
  }[];
}

export interface IntradayBar {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

async function timeSeries(symbol: string, params: Record<string, string>, missing: string): Promise<IntradayBar[]> {
  const key = process.env.TWELVEDATA_API_KEY;
  if (!key) {
    throw new DataError("This chart is not set up yet: the Twelve Data API key is missing.", 503);
  }

  const query = new URLSearchParams({ symbol, ...params });
  let res: Response;
  try {
    res = await fetch(`${BASE_URL}/time_series?${query}`, {
      headers: { Authorization: `apikey ${key}` },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new DataError("Could not reach the chart data provider. Try again.", 502);
  }

  const body = (await res.json().catch(() => null)) as TimeSeries | null;
  // Twelve Data often reports errors inside a normal-looking answer.
  const code = body?.status === "error" ? (body.code ?? 500) : res.ok ? 200 : res.status;
  if (code === 401 || code === 403) throw new DataError("The Twelve Data API key was refused.", 502);
  if (code === 429) throw new DataError("Too many chart requests right now. Wait a minute.", 429);
  if (code === 404 || code === 400) throw new DataError(missing, 404);
  if (code !== 200 || !body) {
    throw new DataError(`The chart data provider answered with an error (${code}).`, 502);
  }

  return (body.values ?? []).map((v) => ({
    date: v.datetime,
    open: Number(v.open),
    high: Number(v.high),
    low: Number(v.low),
    close: Number(v.close),
    volume: Number(v.volume ?? 0),
  }));
}

/** About the last five trading days of five-minute bars, newest first. */
export function getIntradayBars(symbol: string): Promise<IntradayBar[]> {
  return timeSeries(symbol, { interval: "5min", outputsize: "400" }, `No intraday prices found for ${symbol}.`);
}

/** Daily bars from `from` (YYYY-MM-DD) to today, newest first; dates as "YYYY-MM-DD". */
export function getDailyBars(symbol: string, from: string): Promise<IntradayBar[]> {
  return timeSeries(
    symbol,
    { interval: "1day", start_date: from, outputsize: "5000" },
    `No daily prices found for ${symbol}.`,
  );
}
