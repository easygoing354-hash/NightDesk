// GET /api/cn/AAPL → the latest company news headlines.

import { shiftDate } from "@/lib/chart";
import { isTicker } from "@/lib/commands";
import { TimedCache, errorResponse } from "@/lib/data-error";
import { getCompanyNews } from "@/lib/finnhub";
import { newYorkDay } from "@/lib/market";
import { buildNews, type NewsData } from "@/lib/news";

const cache = new TimedCache<NewsData>(5 * 60 * 1000);

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ symbol: string }> },
) {
  const symbol = decodeURIComponent((await params).symbol).toUpperCase();
  if (!isTicker(symbol)) {
    return Response.json({ error: `${symbol} is not a valid ticker.` }, { status: 400 });
  }

  const hit = cache.get(symbol);
  if (hit) return Response.json(hit);

  try {
    const today = newYorkDay(new Date());
    // Finnhub's free plan covers about a year of company news; a month is plenty here.
    const raw = await getCompanyNews(symbol, shiftDate(today, 1), today);
    const data = buildNews(symbol, Array.isArray(raw) ? raw : []);
    cache.set(symbol, data);
    return Response.json(data);
  } catch (err) {
    return errorResponse(err, `CN ${symbol}`);
  }
}
