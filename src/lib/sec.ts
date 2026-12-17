// Talks to SEC EDGAR (https://www.sec.gov/edgar), the free US government
// database of company filings. No API key needed, but SEC asks every
// program to say who it is in the User-Agent header.

import "server-only";
import tickers from "@/data/sec-tickers.json";
import { DataError } from "./data-error";
import type { SecCompanyFacts } from "./financials";

const BASE_URL = process.env.SEC_BASE_URL ?? "https://data.sec.gov";
// Set SEC_USER_AGENT to e.g. "NightDesk your@email.com" to follow SEC's rules fully.
const USER_AGENT = process.env.SEC_USER_AGENT ?? "NightDesk/1.0 (personal research tool)";

const CIKS = tickers as Record<string, number>;

/** SEC's company number for a ticker. SEC writes BRK.B as BRK-B. */
export function cikFor(symbol: string): number | null {
  return CIKS[symbol] ?? CIKS[symbol.replace(/\./g, "-")] ?? null;
}

export async function getCompanyFacts(cik: number): Promise<SecCompanyFacts> {
  const url = `${BASE_URL}/api/xbrl/companyfacts/CIK${String(cik).padStart(10, "0")}.json`;
  let res: Response;
  try {
    res = await fetch(url, {
      headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new DataError("Could not reach SEC EDGAR. Try again.", 502);
  }
  if (res.status === 404) {
    throw new DataError("SEC has no financial statements for this company. Funds and ETFs do not file them.", 404);
  }
  if (res.status === 403 || res.status === 429) {
    throw new DataError("SEC is limiting requests right now. Try again in a minute.", 429);
  }
  if (!res.ok) {
    throw new DataError(`SEC answered with an error (${res.status}).`, 502);
  }
  return (await res.json()) as SecCompanyFacts;
}
