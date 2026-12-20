// GET /api/cn/AAPL → the latest company news headlines: free-to-read sources
// only, and only articles about the company (see src/lib/news.ts).
//
// Sources: Finnhub's /company-news, plus Yahoo Finance's per-ticker headline
// feed (free, no key). If Yahoo's feed fails, Finnhub's articles still show.

import { shiftDate } from "@/lib/chart";
import { isTicker } from "@/lib/commands";
import { TimedCache, errorResponse } from "@/lib/data-error";
import { CRYPTO, isCrypto } from "@/lib/crypto";
import { getCompanyNews, getMarketNews, getProfile } from "@/lib/finnhub";
import { newYorkDay } from "@/lib/market";
import { buildCompanyNews, buildNews, parseYahooRss, type NewsData, type RawNews } from "@/lib/news";

// YAHOO_RSS_BASE_URL is only for testing against a stand-in server.
const YAHOO_RSS = process.env.YAHOO_RSS_BASE_URL ?? "https://feeds.finance.yahoo.com/rss/2.0/headline";

/** Yahoo Finance's headlines for one ticker, or none if the feed fails. */
async function yahooHeadlines(symbol: string): Promise<RawNews[]> {
  try {
    const url = `${YAHOO_RSS}?${new URLSearchParams({ s: symbol, region: "US", lang: "en-US" })}`;
    const res = await fetch(url, {
      headers: { "User-Agent": "NightDesk/1.0 (personal research tool)" },
      cache: "no-store",
      signal: AbortSignal.timeout(6000),
    });
    return res.ok ? parseYahooRss(await res.text()) : [];
  } catch {
    return [];
  }
}

const cache = new TimedCache<NewsData>(5 * 60 * 1000);

export async function GET(
  request: Request,
  { params }: { params: Promise<{ symbol: string }> },
) {
  const symbol = decodeURIComponent((await params).symbol).toUpperCase();
  if (!isTicker(symbol)) {
    return Response.json({ error: `${symbol} is not a valid ticker.` }, { status: 400 });
  }

  const hit = cache.get(symbol);
  if (hit) return Response.json(hit);

  try {
    if (isCrypto(symbol)) {
      // Finnhub has crypto news as one feed; keep the stories about this coin.
      const all = await getMarketNews("crypto");
      const name = CRYPTO[symbol].name.toLowerCase();
      const about = (Array.isArray(all) ? all : []).filter((n) =>
        `${n.headline} ${n.summary ?? ""}`.toLowerCase().includes(name) ||
        new RegExp(`\\b${symbol}\\b`, "i").test(n.headline),
      );
      const data = buildNews(symbol, about);
      cache.set(symbol, data);
      return Response.json(data);
    }

    const today = newYorkDay(new Date());
    // Finnhub's free plan covers about a year of company news; a month is plenty here.
    const [raw, profile, yahoo] = await Promise.all([
      getCompanyNews(symbol, shiftDate(today, 1), today),
      // The company's name, to check each headline is about it.
      getProfile(symbol).catch(() => null),
      yahooHeadlines(symbol),
    ]);
    const finnhub = Array.isArray(raw) ? raw : [];
    // TEMPORARY DEBUG: remove before merging.
    const sp = new URL(request.url).searchParams;
    if (sp.get("debug") === "2") {
      const r = await getCompanyNews(symbol, sp.get("from") ?? "2026-12-01", sp.get("to") ?? "2026-12-18").catch((e) => String(e));
      return Response.json({ n: Array.isArray(r) ? r.length : r, first: Array.isArray(r) ? r.slice(0, 3) : null });
    }
    if (sp.get("debug") === "1") {
      return Response.json({
        profile: profile?.name,
        finnhubCount: finnhub.length,
        yahooCount: yahoo.length,
        finnhub: finnhub.slice(0, 40).map((n) => ({ h: n.headline, s: n.source, u: n.url.slice(0, 60), r: n.related, t: n.datetime })),
      });
    }
    const data = buildCompanyNews(symbol, profile?.name, [...finnhub, ...yahoo], Math.floor(Date.now() / 1000));
    cache.set(symbol, data);
    return Response.json(data);
  } catch (err) {
    return errorResponse(err, `CN ${symbol}`);
  }
}
