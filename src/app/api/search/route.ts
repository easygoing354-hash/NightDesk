// GET /api/search?q=APP → ticker suggestions for the command bar.

import { CRYPTO } from "@/lib/crypto";
import { TimedCache, errorResponse } from "@/lib/data-error";
import { searchSymbols } from "@/lib/finnhub";
import { buildSuggestions, type Suggestion } from "@/lib/search";

const cache = new TimedCache<Suggestion[]>(60 * 60 * 1000, 1000);

export async function GET(request: Request) {
  const q = (new URL(request.url).searchParams.get("q") ?? "").trim().toUpperCase();
  if (!/^[A-Z0-9 .&-]{1,30}$/.test(q)) return Response.json({ suggestions: [] });

  // Bitcoin and Ethereum come first when the text matches them.
  const crypto: Suggestion[] = Object.entries(CRYPTO)
    .filter(([sym, c]) => sym.startsWith(q) || c.name.toUpperCase().startsWith(q))
    .map(([sym, c]) => ({ symbol: sym, name: `${c.name.toUpperCase()} (CRYPTO)` }));

  const hit = cache.get(q);
  if (hit) return Response.json({ suggestions: hit });

  try {
    const raw = await searchSymbols(q);
    const suggestions = [
      ...crypto,
      ...buildSuggestions(q, raw.result ?? []).filter((s) => !(s.symbol in CRYPTO)),
    ].slice(0, 6);
    cache.set(q, suggestions);
    return Response.json({ suggestions });
  } catch (err) {
    return errorResponse(err, `search ${q}`);
  }
}
