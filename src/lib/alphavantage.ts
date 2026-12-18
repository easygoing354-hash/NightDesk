// Talks to Alpha Vantage (https://www.alphavantage.co), NightDesk's source of
// long EPS history: every quarter's reported EPS against analysts' estimate.
//
// This file only runs on the server. The API key is read from the
// ALPHAVANTAGE_API_KEY environment variable and is never sent to the browser.
// Free plan: 25 calls a day, so the stock page keeps each answer for a day.

import "server-only";
import { DataError } from "./data-error";

// ALPHAVANTAGE_BASE_URL is only for testing against a stand-in server.
const BASE_URL = process.env.ALPHAVANTAGE_BASE_URL ?? "https://www.alphavantage.co";

/** One quarter from function=EARNINGS. Numbers come as text, "None" when missing. */
export interface AlphaVantageQuarter {
  fiscalDateEnding: string;
  reportedDate?: string;
  reportedEPS?: string;
  estimatedEPS?: string;
}

export function hasAlphaVantageKey(): boolean {
  return Boolean(process.env.ALPHAVANTAGE_API_KEY);
}

/** Every reported quarter, newest first. */
export async function getEarningsHistory(symbol: string): Promise<AlphaVantageQuarter[]> {
  const key = process.env.ALPHAVANTAGE_API_KEY;
  if (!key) throw new DataError("The Alpha Vantage API key is missing.", 503);

  const params = new URLSearchParams({ function: "EARNINGS", symbol, apikey: key });
  let res: Response;
  try {
    res = await fetch(`${BASE_URL}/query?${params}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new DataError("Could not reach Alpha Vantage. Try again.", 502);
  }

  const body = (await res.json().catch(() => null)) as
    | { quarterlyEarnings?: AlphaVantageQuarter[]; Information?: string; Note?: string; "Error Message"?: string }
    | null;
  // Alpha Vantage reports limits and errors inside a normal-looking answer.
  if (!res.ok || !body) throw new DataError(`Alpha Vantage answered with an error (${res.status}).`, 502);
  if (body.Information || body.Note) throw new DataError("Alpha Vantage's daily limit is used up.", 429);
  if (body["Error Message"]) throw new DataError(`No EPS history found for ${symbol}.`, 404);
  return body.quarterlyEarnings ?? [];
}
