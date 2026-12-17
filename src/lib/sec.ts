// Talks to SEC EDGAR (https://www.sec.gov/edgar), the free US government
// database of company filings. No API key needed, but SEC asks every
// program to say who it is in the User-Agent header.

import "server-only";
import tickers from "@/data/sec-tickers.json";
import { DataError } from "./data-error";
import type { SecFilingList } from "./explainer";
import type { SecCompanyFacts } from "./financials";

const BASE_URL = process.env.SEC_BASE_URL ?? "https://data.sec.gov";
// Set SEC_USER_AGENT to e.g. "NightDesk your@email.com" to follow SEC's rules fully.
const USER_AGENT = process.env.SEC_USER_AGENT ?? "NightDesk/1.0 (personal research tool)";

const CIKS = tickers as Record<string, number>;

/** SEC's company number for a ticker. SEC writes BRK.B as BRK-B. */
export function cikFor(symbol: string): number | null {
  return CIKS[symbol] ?? CIKS[symbol.replace(/\./g, "-")] ?? null;
}

async function getJson<T>(path: string, notFound: string): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new DataError("Could not reach SEC EDGAR. Try again.", 502);
  }
  if (res.status === 404) throw new DataError(notFound, 404);
  if (res.status === 403 || res.status === 429) {
    throw new DataError("SEC is limiting requests right now. Try again in a minute.", 429);
  }
  if (!res.ok) {
    throw new DataError(`SEC answered with an error (${res.status}).`, 502);
  }
  return (await res.json()) as T;
}

const cikPath = (cik: number) => `CIK${String(cik).padStart(10, "0")}.json`;

export function getCompanyFacts(cik: number): Promise<SecCompanyFacts> {
  return getJson(
    `/api/xbrl/companyfacts/${cikPath(cik)}`,
    "SEC has no financial statements for this company. Funds and ETFs do not file them.",
  );
}

/** The company's list of recent filings (about the last thousand). */
export async function getRecentFilings(cik: number): Promise<SecFilingList> {
  const body = await getJson<{ filings: { recent: SecFilingList } }>(
    `/submissions/${cikPath(cik)}`,
    "SEC has no filings list for this company.",
  );
  return body.filings.recent;
}
