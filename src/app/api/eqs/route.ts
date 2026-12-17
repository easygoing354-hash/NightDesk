// GET /api/eqs?sector=Technology&size=large&dividend=any&swing=any
// → up to 50 US stocks that match, largest first.

import { TimedCache, errorResponse } from "@/lib/data-error";
import { getScreener } from "@/lib/fmp";
import { filtersToQuery, parseFilters, screenerParams, toScreenerRows, type ScreenerRow } from "@/lib/screener";

// FMP allows 250 calls a day, so the same search is answered from memory for an hour.
const cache = new TimedCache<{ rows: ScreenerRow[] }>(60 * 60 * 1000, 100);

export async function GET(request: Request) {
  const filters = parseFilters(new URL(request.url).searchParams);
  const key = filtersToQuery(filters);
  const hit = cache.get(key);
  if (hit) return Response.json(hit);

  try {
    const rows = toScreenerRows(await getScreener(screenerParams(filters)));
    const data = { rows };
    cache.set(key, data);
    return Response.json(data);
  } catch (err) {
    return errorResponse(err, "EQS");
  }
}
