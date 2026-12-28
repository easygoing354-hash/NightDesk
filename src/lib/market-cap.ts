// Finnhub's market cap is worked out at the last close: moved to the price now,
// so it agrees with the share price shown next to it.

import type { FinnhubProfile, FinnhubQuote } from "./finnhub";

export function marketCapNow(
  profile: Pick<FinnhubProfile, "marketCapitalization">,
  quote: Pick<FinnhubQuote, "c" | "pc">,
): number | null {
  if (!profile.marketCapitalization) return null;
  const moved = quote.c && quote.pc ? quote.c / quote.pc : 1;
  return profile.marketCapitalization * 1e6 * moved;
}
