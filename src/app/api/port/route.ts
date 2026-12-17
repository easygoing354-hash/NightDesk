// GET /api/port → the portfolio pie: each holding's share in percent, with
// today's and since-bought changes. No dollar amounts or share counts.

import { TimedCache, errorResponse } from "@/lib/data-error";
import { getQuote } from "@/lib/finnhub";
import { buildPortfolio, parsePortfolio, type PortfolioData } from "@/lib/portfolio";

const cache = new TimedCache<PortfolioData>(30_000, 1);

export async function GET() {
  const holdings = parsePortfolio(process.env.PORTFOLIO);
  if (holdings.length === 0) {
    return Response.json({ error: "The portfolio is not set up yet (PORTFOLIO setting missing)." }, { status: 503 });
  }

  const hit = cache.get("port");
  if (hit) return Response.json(hit);

  try {
    const quotes = new Map<string, { price: number; previousClose: number }>();
    await Promise.all(
      holdings.map(async (h) => {
        const q = await getQuote(h.symbol);
        quotes.set(h.symbol, { price: q.c, previousClose: q.pc });
      }),
    );
    const data = buildPortfolio(holdings, quotes);
    cache.set("port", data);
    return Response.json(data);
  } catch (err) {
    return errorResponse(err, "PORT");
  }
}
