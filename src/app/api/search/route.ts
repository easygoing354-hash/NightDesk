// GET /api/search?q=APP → ticker suggestions for the command bar.
// Most answers come from the saved SEC list, so typing costs no Finnhub calls.

import index from "@/data/search-index.json";
import { TimedCache, errorResponse } from "@/lib/data-error";
import { searchSymbols } from "@/lib/finnhub";
import { findSuggestions, type IndexRow, type Suggestion } from "@/lib/search";

const cache = new TimedCache<Suggestion[]>(60 * 60 * 1000, 1000);

// Vercel's edge keeps each answer a day, and for a week more it answers at once
// with the kept copy while it fetches a fresh one.
const CACHE_HEADERS = { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800" };

export async function GET(request: Request) {
  const q = (new URL(request.url).searchParams.get("q") ?? "").trim().toUpperCase();
  if (!/^[A-Z0-9 .&-]{1,30}$/.test(q)) {
    return Response.json({ suggestions: [] }, { headers: CACHE_HEADERS });
  }

  const hit = cache.get(q);
  if (hit) return Response.json({ suggestions: hit }, { headers: CACHE_HEADERS });

  try {
    const suggestions = await findSuggestions(
      q,
      index as IndexRow[],
      async (text) => (await searchSymbols(text)).result ?? [],
    );
    cache.set(q, suggestions);
    return Response.json({ suggestions }, { headers: CACHE_HEADERS });
  } catch (err) {
    return errorResponse(err, `search ${q}`);
  }
}
