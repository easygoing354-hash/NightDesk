// Finnhub's market cap is worked out at the last close: moved to the price now,
// so it agrees with the share price shown next to it. Left alone when it already
// uses the price now, so a day's move is never counted twice.

import type { FinnhubProfile, FinnhubQuote } from "./finnhub";

export function marketCapNow(
  profile: Pick<FinnhubProfile, "marketCapitalization" | "shareOutstanding">,
  quote: Pick<FinnhubQuote, "c" | "pc">,
): number | null {
  if (!profile.marketCapitalization) return null;
  const cap = profile.marketCapitalization * 1e6;
  if (!quote.c || !quote.pc) return cap;
  const usedPrice = profile.shareOutstanding ? profile.marketCapitalization / profile.shareOutstanding : null;
  const off = (price: number) => Math.abs(usedPrice! / price - 1);
  if (usedPrice !== null && off(quote.c) < 0.002 && off(quote.c) < off(quote.pc)) return cap;
  return cap * (quote.c / quote.pc);
}
