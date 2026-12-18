// Turns Finnhub's three raw answers into one DesData.
// Kept separate from the network code so it can be tested on its own.

import type { DesData } from "./des";
import type { FinnhubMetrics, FinnhubProfile, FinnhubQuote } from "./finnhub";

/** A number, or null when missing, not a number, or zero-as-"unknown". */
function num(value: number | null | undefined, zeroIsMissing = false): number | null {
  if (value === null || value === undefined || !Number.isFinite(value)) return null;
  if (zeroIsMissing && value === 0) return null;
  return value;
}

function text(value: string | undefined): string | null {
  return value && value.trim() ? value.trim() : null;
}

/**
 * Returns null when Finnhub doesn't know the ticker: the profile is empty
 * and the quote is all zeros.
 */
export function buildDes(
  symbol: string,
  quote: FinnhubQuote,
  profile: FinnhubProfile,
  metrics: FinnhubMetrics,
): DesData | null {
  const hasProfile = Boolean(profile.name);
  const hasQuote = num(quote.c, true) !== null;
  if (!hasProfile && !hasQuote) return null;

  const m = metrics.metric ?? {};
  const millions = (v: number | undefined) => {
    const n = num(v, true);
    return n === null ? null : n * 1e6;
  };

  return {
    symbol,
    name: text(profile.name) ?? symbol,
    exchange: text(profile.exchange),
    industry: text(profile.finnhubIndustry),
    country: text(profile.country),
    currency: text(profile.currency),
    ipo: text(profile.ipo),
    website: text(profile.weburl),
    logo: text(profile.logo),

    price: num(quote.c) ?? 0,
    change: num(quote.d),
    changePercent: num(quote.dp),
    open: num(quote.o, true),
    high: num(quote.h, true),
    low: num(quote.l, true),
    previousClose: num(quote.pc, true),
    asOf: quote.t ? new Date(quote.t * 1000).toISOString() : null,

    marketCap: millions(profile.marketCapitalization),
    sharesOutstanding: millions(profile.shareOutstanding),
    pe: num(m.peTTM) ?? num(m.peBasicExclExtraTTM),
    week52High: num(m["52WeekHigh"], true),
    week52Low: num(m["52WeekLow"], true),
    beta: num(m.beta),
    dividendYield: num(m.dividendYieldIndicatedAnnual),
    avgVolume: millions(m["10DayAverageTradingVolume"]),
    eps: num(m.epsTTM) ?? num(m.epsExclExtraItemsTTM),
    dividendPerShare: num(m.dividendPerShareAnnual),
    payoutRatio: num(m.payoutRatioTTM),
  };
}
