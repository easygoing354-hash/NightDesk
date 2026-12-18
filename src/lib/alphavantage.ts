// Talks to Alpha Vantage (https://www.alphavantage.co), NightDesk's source of
// long EPS history (every quarter's reported EPS against analysts' estimate)
// and of a newly announced quarter's income statement before its SEC filing.
//
// This file only runs on the server. The API key is read from the
// ALPHAVANTAGE_API_KEY environment variable and is never sent to the browser.
// Free plan: 25 calls a day, so each answer is kept a day in Next.js's shared
// cache: one saved copy for every server instance, kept across deploys.
// Errors (like the daily limit) are never kept.

import "server-only";
import { unstable_cache } from "next/cache";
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

/** One quarter from function=INCOME_STATEMENT. Dollars as text, "None" when missing. */
export interface AlphaVantageIncome {
  fiscalDateEnding: string;
  totalRevenue?: string;
  grossProfit?: string;
  costOfRevenue?: string;
  researchAndDevelopment?: string;
  operatingIncome?: string;
  incomeTaxExpense?: string;
  netIncome?: string;
}

export function hasAlphaVantageKey(): boolean {
  return Boolean(process.env.ALPHAVANTAGE_API_KEY);
}

type Answer = {
  quarterlyEarnings?: AlphaVantageQuarter[];
  quarterlyReports?: AlphaVantageIncome[];
  Information?: string;
  Note?: string;
  "Error Message"?: string;
};

async function query(fn: "EARNINGS" | "INCOME_STATEMENT", symbol: string, missing: string): Promise<Answer> {
  const key = process.env.ALPHAVANTAGE_API_KEY;
  if (!key) throw new DataError("The Alpha Vantage API key is missing.", 503);

  const params = new URLSearchParams({ function: fn, symbol, apikey: key });
  let res: Response;
  try {
    res = await fetch(`${BASE_URL}/query?${params}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new DataError("Could not reach Alpha Vantage. Try again.", 502);
  }

  const body = (await res.json().catch(() => null)) as Answer | null;
  // Alpha Vantage reports limits and errors inside a normal-looking answer.
  if (!res.ok || !body) throw new DataError(`Alpha Vantage answered with an error (${res.status}).`, 502);
  if (body.Information || body.Note) throw new DataError("Alpha Vantage's daily limit is used up.", 429);
  if (body["Error Message"]) throw new DataError(missing, 404);
  return body;
}

const DAY = 24 * 60 * 60;

const cachedEarnings = unstable_cache(
  async (symbol: string) =>
    (await query("EARNINGS", symbol, `No EPS history found for ${symbol}.`)).quarterlyEarnings ?? [],
  ["alphavantage-earnings-v1"],
  { revalidate: DAY },
);

const cachedIncome = unstable_cache(
  async (symbol: string) =>
    (await query("INCOME_STATEMENT", symbol, `No income statement found for ${symbol}.`)).quarterlyReports ?? [],
  ["alphavantage-income-v1"],
  { revalidate: DAY },
);

/** Every reported quarter's EPS, newest first. */
export function getEarningsHistory(symbol: string): Promise<AlphaVantageQuarter[]> {
  return cachedEarnings(symbol);
}

/** Every quarter's income statement, newest first. */
export function getIncomeStatements(symbol: string): Promise<AlphaVantageIncome[]> {
  return cachedIncome(symbol);
}
